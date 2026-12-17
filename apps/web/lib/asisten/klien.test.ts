import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { tanyaAsisten } from "./klien";
import type { PermintaanTanya } from "./kontrak";

const TOKEN = "rahasia-uji-".padEnd(32, "x");
const ID = "11111111-1111-1111-1111-111111111111";
const permintaan: PermintaanTanya = {
  permintaan_id: ID,
  percakapan_id: ID,
  tanggal_hari_ini: "2026-12-20",
  pertanyaan: "  Berapa batas SKS?  ",
};
const sitasi = {
  jenis: "potongan",
  regulasi: "Peraturan Akademik",
  version_id: ID,
  versi: "2",
  heading: "Pasal 12",
  chunk_id: ID,
  page_start: 7,
  page_end: 8,
  kutipan: "kutipan",
};
const dasar = {
  jawaban: "teks",
  pilihan: [],
  tanggal_pilihan: [],
  tanggal_acuan: "2026-12-20",
  sitasi: [],
  alasan: null,
  regulasi_belum_tersedia: [],
  meta: { model: "m", panggilan_model: 1, durasi_ms: 10 },
};
const jawaban = { ...dasar, status: "JAWABAN", sitasi: [sitasi] };
const tanyaBalik = { ...dasar, status: "TANYA_BALIK", tanggal_acuan: null, pilihan: ["a", "b"] };
const tolak = { ...dasar, status: "TOLAK", alasan: "di_luar_cakupan" };

const fetchTiruan = vi.fn<typeof fetch>();

function balas(status: number, badan: unknown) {
  const isi = typeof badan === "string" ? badan : JSON.stringify(badan);
  fetchTiruan.mockResolvedValue(new Response(isi, { status }));
}

beforeEach(() => {
  vi.stubEnv("KYRION_AI_URL", "http://ai:8000");
  vi.stubEnv("KYRION_AI_TOKEN", TOKEN);
  vi.stubEnv("KYRION_AI_TOKEN_FILE", "");
  vi.stubGlobal("fetch", fetchTiruan);
});

afterEach(() => {
  fetchTiruan.mockReset();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("tanyaAsisten", () => {
  it.each([jawaban, tanyaBalik, tolak])("meneruskan 200 $status dan membuang field asing", async (badan) => {
    balas(200, { ...badan, asing: 1 });
    expect(await tanyaAsisten(permintaan)).toEqual({ ok: true, respons: badan });
  });

  it("mengirim header, opsi, dan badan sesuai kontrak", async () => {
    const batas = vi.spyOn(AbortSignal, "timeout");
    balas(200, tolak);
    await tanyaAsisten(permintaan);
    const [url, init] = fetchTiruan.mock.calls[0];
    expect(url).toBe("http://ai:8000/v1/tanya");
    expect(init).toMatchObject({ method: "POST", cache: "no-store", redirect: "error" });
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(String(init?.body))).toEqual({ ...permintaan, pertanyaan: "Berapa batas SKS?", riwayat: [] });
    expect(batas).toHaveBeenCalledWith(45_000);
  });

  it.each([
    ["JAWABAN tanpa sitasi", { ...jawaban, sitasi: [] }],
    ["TOLAK tanpa alasan", { ...tolak, alasan: null }],
    ["TANYA_BALIK satu pilihan", { ...tanyaBalik, pilihan: ["a"] }],
    ["tanggal_pilihan tidak sejajar", { ...tanyaBalik, tanggal_pilihan: ["2026-01-01"] }],
    ["tanggal_pilihan pada TOLAK", { ...tolak, tanggal_pilihan: ["2026-01-01"] }],
    ["halaman terbalik", { ...jawaban, sitasi: [{ ...sitasi, page_end: 6 }] }],
    ["bukan JSON", "<html>"],
  ])("200 %s menjadi respons_tidak_valid", async (_nama, badan) => {
    balas(200, badan);
    expect(await tanyaAsisten(permintaan)).toEqual({ ok: false, kode: "respons_tidak_valid" });
  });

  it.each([
    [400, "permintaan_tidak_valid", "permintaan_tidak_valid"],
    [401, "tidak_terautentikasi", "tidak_sah"],
    [429, "kuota_habis", "kuota_habis"],
    [503, "layanan_sibuk", "layanan_sibuk"],
    [503, "asisten_tidak_tersedia", "asisten_tidak_tersedia"],
    [504, "waktu_habis", "waktu_habis"],
    [500, "lain", "asisten_tidak_tersedia"],
  ])("%i %s menjadi %s", async (status, kodeServer, kode) => {
    balas(status, { kode: kodeServer, pesan: "p" });
    expect(await tanyaAsisten(permintaan)).toEqual({ ok: false, kode });
  });

  it("timeout klien menjadi waktu_habis", async () => {
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
    fetchTiruan.mockRejectedValue(new DOMException("habis", "TimeoutError"));
    expect(await tanyaAsisten(permintaan)).toEqual({ ok: false, kode: "waktu_habis" });
  });

  it("jaringan putus menjadi jaringan tanpa membawa galat asli", async () => {
    fetchTiruan.mockRejectedValue(new TypeError(`Bearer ${TOKEN}`));
    const hasil = await tanyaAsisten(permintaan);
    expect(hasil).toEqual({ ok: false, kode: "jaringan" });
    expect(JSON.stringify(hasil)).not.toContain(TOKEN);
  });

  it("redirect ditolak dan alamat tujuan tidak pernah dipanggil (fetch asli)", async () => {
    vi.unstubAllGlobals();
    const jalur: string[] = [];
    const server = createServer((req, res) => {
      jalur.push(req.url ?? "");
      res.writeHead(307, { location: "/lain" }).end();
    });
    await new Promise<void>((selesai) => server.listen(0, "127.0.0.1", selesai));
    vi.stubEnv("KYRION_AI_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    try {
      expect(await tanyaAsisten(permintaan)).toEqual({ ok: false, kode: "jaringan" });
      expect(jalur).toEqual(["/v1/tanya"]);
    } finally {
      server.close();
    }
  });

  it("konfigurasi salah menjadi tidak_sah tanpa memanggil fetch", async () => {
    vi.stubEnv("KYRION_AI_TOKEN", "pendek");
    expect(await tanyaAsisten(permintaan)).toEqual({ ok: false, kode: "tidak_sah" });
    expect(fetchTiruan).not.toHaveBeenCalled();
  });

  it.each([
    ["pertanyaan kosong", { pertanyaan: "   " }],
    ["pertanyaan terlalu panjang", { pertanyaan: "a".repeat(1001) }],
    ["tanggal tidak ada", { tanggal_hari_ini: "2026-02-30" }],
    ["id bukan UUID", { percakapan_id: "1" }],
    ["riwayat 7 pesan", { riwayat: Array(7).fill({ peran: "pengguna", isi: "a" }) }],
    ["field asing", { user_id: ID }],
  ])("permintaan %s ditolak sebelum fetch", async (_nama, ubah) => {
    expect(await tanyaAsisten({ ...permintaan, ...ubah } as PermintaanTanya)).toEqual({
      ok: false,
      kode: "permintaan_tidak_valid",
    });
    expect(fetchTiruan).not.toHaveBeenCalled();
  });

  it("batas panjang dihitung per code point seperti Python", async () => {
    balas(200, tolak);
    expect((await tanyaAsisten({ ...permintaan, pertanyaan: "😀".repeat(1000) })).ok).toBe(true);
  });
});

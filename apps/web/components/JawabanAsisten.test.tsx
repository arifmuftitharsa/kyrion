import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import JawabanAsisten from "./JawabanAsisten";

type Props = Partial<Parameters<typeof JawabanAsisten>[0]>;

const tampil = (props: Props) =>
  renderToStaticMarkup(<JawabanAsisten status="JAWABAN" jawaban="isi" sitasi={[]} {...props} />);
const sitasi = (heading: string) => ({ regulasi: "Prosedur Cuti Akademik", versi: "2026", heading });

// Gambar dan tautan di jawaban bisa dipakai untuk mengirim data keluar, jadi harus tetap berupa teks.
describe("JawabanAsisten (F-40 butir 4)", () => {
  it.each([
    "![x](https://evil.example/?d=rahasia)",
    '<img src="https://evil.example/x.png">',
    "[klik di sini](https://evil.example)",
    '<a href="https://evil.example">klik</a>',
    "https://evil.example",
  ])("%j tidak menjadi gambar atau tautan", (jawaban) => {
    const html = tampil({ jawaban });
    expect(html).not.toMatch(/<(img|a)[\s>]/);
    expect(html).toContain("evil.example");
  });

  it("satu baris per bagian yang dirujuk, tanpa kembar", () => {
    const html = tampil({ sitasi: [sitasi("Pasal 4"), sitasi("Pasal 6"), sitasi("Pasal 4")] });
    expect(html.match(/Versi 2026, Pasal \d/g)).toEqual(["Versi 2026, Pasal 4", "Versi 2026, Pasal 6"]);
  });

  it("tanpa sitasi: tidak ada kotak Sumber yang kosong", () => {
    expect(tampil({})).not.toContain("Sumber");
  });
});

describe("JawabanAsisten: keterangan di bawah jawaban", () => {
  it("penolakan disebut beserta alasannya (F-42)", () => {
    const html = tampil({ status: "TOLAK", alasan: "di_luar_cakupan" });
    expect(html).toContain("Tidak dijawab: di luar cakupan regulasi kampus.");
  });

  // Alasan tidak disimpan di messages, jadi percakapan lama tidak memilikinya.
  it("penolakan di percakapan lama tetap dikenali", () => {
    expect(tampil({ status: "TOLAK" })).toContain("Tidak dijawab.");
    expect(tampil({ status: "JAWABAN" })).not.toContain("Tidak dijawab");
  });

  it("tanggal acuan dan regulasi yang belum bisa dicari disebut", () => {
    const html = tampil({ tanggalAcuan: "2026-12-24", regulasiBelumTersedia: ["Pedoman Magang", "Pedoman Asrama"] });
    expect(html).toMatch(/Dicari di versi yang berlaku per tanggal <time[^>]*>24 Desember 2026<\/time>\./);
    expect(html).toContain("Regulasi ini belum tersedia untuk dicari: Pedoman Magang, Pedoman Asrama.");
  });
});

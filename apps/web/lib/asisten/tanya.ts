// Orkestrasi satu giliran tanya-jawab. Semua efek lewat dependensi yang disuntik (lihat app/tanya/actions.ts),
// jadi modul ini hanya mengimpor tipe dari lapisan server dan bisa diuji dengan tiruan.
import type { tanyaAsisten } from "@/lib/asisten/klien";
import type { PermintaanTanya, ResponsTanya } from "@/lib/asisten/kontrak";
import type { cariPercakapanMilik, riwayatTerakhir, simpanGiliran } from "@/lib/data/percakapan";
import type { catatPercobaan } from "@/lib/data/percobaan-tanya";
import { todayInJakarta } from "@/lib/domain/tanggal";
import type { catatKejadian } from "@/lib/log/keamanan";
import type { SesiPengguna } from "@/lib/sesi";
import type { MasukanTanya } from "@/lib/skema";

// Sama dengan batas isi PesanRiwayat di kontrak.py.
const MAKS_ISI_RIWAYAT = 1000;

export interface DepsTanya {
  cariPercakapanMilik: typeof cariPercakapanMilik;
  catatPercobaan: typeof catatPercobaan;
  riwayatTerakhir: typeof riwayatTerakhir;
  tanyaAsisten: typeof tanyaAsisten;
  simpanGiliran: typeof simpanGiliran;
  catatKejadian: typeof catatKejadian;
  randomUUID: () => string;
  jam: () => Date;
}

type KodeGagal = "masukan_tidak_valid" | "tidak_ditemukan" | "batas_laju" | "asisten_tidak_tersedia";

/** Sitasi untuk UI: tanpa kutipan, chunk_id, version_id, dan halaman. */
export type SitasiUi = Pick<ResponsTanya["sitasi"][number], "regulasi" | "versi" | "heading">;

export type HasilTanyaUi =
  | (Pick<
      ResponsTanya,
      "status" | "jawaban" | "pilihan" | "tanggal_pilihan" | "tanggal_acuan" | "regulasi_belum_tersedia" | "alasan"
    > & { ok: true; sitasi: SitasiUi[]; percakapanId: string; percakapanBaru: boolean })
  | { ok: false; kode: KodeGagal; pesan: string };

export function gagalTanya(kode: Exclude<KodeGagal, "batas_laju">): HasilTanyaUi {
  const pesan = {
    masukan_tidak_valid: "Pertanyaan tidak valid. Isi 1 sampai 1000 karakter.",
    tidak_ditemukan: "Percakapan tidak ditemukan.",
    asisten_tidak_tersedia: "Asisten sedang tidak tersedia. Coba lagi nanti.",
  }[kode];
  return { ok: false, kode, pesan };
}

// Dibulatkan ke atas agar pengguna tidak diminta mencoba sebelum batasnya benar-benar longgar.
function lamaTunggu(detik: number): string {
  if (detik < 60) return `${detik} detik`;
  const menit = Math.ceil(detik / 60);
  if (menit < 60) return `${menit} menit`;
  const jam = `${Math.floor(menit / 60)} jam`;
  const sisaMenit = menit % 60;
  return sisaMenit ? `${jam} ${sisaMenit} menit` : jam;
}

type PesanLama = Awaited<ReturnType<typeof riwayatTerakhir>>[number];

const ditolak = (pesan?: PesanLama) => pesan?.responseType === "TOLAK";

/** Pertanyaan selalu tepat sebelum jawabannya, jadi keduanya dibuang: riwayat penolakan membuat model ikut menolak. */
const tanpaPenolakan = (pesan: PesanLama[]) => pesan.filter((p, i) => !ditolak(p) && !ditolak(pesan[i + 1]));

function keRiwayatKontrak(pesan: PesanLama[]): NonNullable<PermintaanTanya["riwayat"]> {
  return tanpaPenolakan(pesan).flatMap(({ role, content }) => {
    // Array.from memotong per code point, seperti Pydantic.
    const isi = Array.from(content.trim()).slice(0, MAKS_ISI_RIWAYAT).join("");
    return isi ? [{ peran: role === "PENGGUNA" ? "pengguna" : "asisten", isi } as const] : [];
  });
}

export async function jalankanTanya(
  { userId, role }: Pick<SesiPengguna, "userId" | "role">,
  masukan: MasukanTanya,
  deps: DepsTanya,
): Promise<HasilTanyaUi> {
  const { pertanyaan, percakapanId: idLama, tanggalDipilih, pilihanDipilih } = masukan;

  // Kepemilikan sebelum batas laju: id yang bukan milik sendiri tidak memakai kuota.
  if (idLama && !(await deps.cariPercakapanMilik(userId, idLama))) return gagalTanya("tidak_ditemukan");

  const percobaan = await deps.catatPercobaan(userId, role);
  if (!percobaan.diizinkan) {
    const sebab = {
      pribadi: "Batas pertanyaan tercapai",
      bersama: "Kuota harian asisten untuk semua pengguna sudah habis",
    }[percobaan.batas];
    const pesan = `${sebab}. Coba lagi dalam ${lamaTunggu(percobaan.sisaDetik)}.`;
    return { ok: false, kode: "batas_laju", pesan };
  }

  const riwayat = idLama ? keRiwayatKontrak(await deps.riwayatTerakhir(userId, idLama)) : [];
  const percakapanBaru = !idLama;
  const percakapanId = idLama ?? deps.randomUUID();

  // Di luar transaksi: catatPercobaan sudah commit, jadi panggilan lambat tidak menahan kunci.
  const mulai = deps.jam();
  const hasil = await deps.tanyaAsisten({
    permintaan_id: percobaan.percobaanId,
    percakapan_id: percakapanId,
    tanggal_hari_ini: todayInJakarta(mulai),
    pertanyaan,
    tanggal_dipilih: tanggalDipilih,
    pilihan_dipilih: pilihanDipilih,
    riwayat,
  });
  if (!hasil.ok) {
    deps.catatKejadian("asisten_gagal", { permintaanId: percobaan.percobaanId, kode: hasil.kode });
    return gagalTanya("asisten_tidak_tersedia");
  }

  const { sitasi, status, jawaban, pilihan, tanggal_pilihan, tanggal_acuan, regulasi_belum_tersedia, alasan } =
    hasil.respons;
  const tersimpan = await deps.simpanGiliran({
    userId,
    percakapanId,
    percakapanBaru,
    pertanyaan,
    jawaban: {
      responseType: status,
      content: jawaban,
      citations: sitasi,
      responseMs: Math.max(0, deps.jam().getTime() - mulai.getTime()),
    },
  });
  // false = percakapan dihapus selagi asisten menjawab.
  if (!tersimpan) return gagalTanya("tidak_ditemukan");

  // Disusun field demi field: field baru di respons tidak otomatis bocor ke klien.
  return {
    ok: true,
    status,
    jawaban,
    pilihan,
    tanggal_pilihan,
    tanggal_acuan,
    regulasi_belum_tersedia,
    alasan,
    sitasi: sitasi.map(({ regulasi, versi, heading }) => ({ regulasi, versi, heading })),
    percakapanId,
    percakapanBaru,
  };
}

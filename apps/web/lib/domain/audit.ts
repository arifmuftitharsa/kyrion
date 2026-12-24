// Uraian log audit untuk halaman Admin (F-15): fungsi murni, tanpa akses data.
import type { NamaIkon } from "@/components/Ikon";
import type { AuditAction } from "@/generated/prisma/client";
import { formatDate } from "@/lib/format";
import { sehariSebelum, todayInJakarta } from "./tanggal";

/** Mengelompokkan entri menurut hari kalender di WIB. `daftar` sudah urut dari yang terbaru. */
export function kelompokHari<T extends { createdAt: Date }>(daftar: T[], sekarang: Date): [judul: string, isi: T[]][] {
  const hariIni = todayInJakarta(sekarang);
  const sebutan = new Map([
    [hariIni, "Hari ini, "],
    [sehariSebelum(hariIni), "Kemarin, "],
  ]);
  const judul = ({ createdAt }: T) => {
    const hari = todayInJakarta(createdAt);
    return `${sebutan.get(hari) ?? ""}${formatDate(hari)}`;
  };
  return [...Map.groupBy(daftar, judul)];
}

interface EntriAudit {
  action: AuditAction;
  /** Teks bebas di basis data. */
  objectType: string;
  keterangan: string | null;
}

/** Menyambung nama pelakunya: "[pelaku] mengesahkan versi". */
interface Tindakan {
  ikon: NamaIkon;
  kalimat: string;
}

const TINDAKAN: Record<Exclude<AuditAction, "PENGHAPUSAN">, Tindakan> = {
  UNGGAH_BERKAS: { ikon: "upload", kalimat: "mengunggah berkas PDF" },
  PENGESAHAN: { ikon: "stamp", kalimat: "mengesahkan versi" },
  PEMBATALAN: { ikon: "ban", kalimat: "membatalkan Draf" },
  GAGAL_VERIFIKASI: { ikon: "shield-x", kalimat: "menemukan berkas yang gagal diverifikasi" },
  BUKA_PERCAKAPAN: { ikon: "eye", kalimat: "membuka percakapan pengguna" },
};

const YANG_DIHAPUS: Record<string, string> = { version: "Draf", regulation: "regulasi", category: "kategori" };

function tindakan({ action, objectType }: EntriAudit): Tindakan {
  if (action !== "PENGHAPUSAN") return TINDAKAN[action];
  // Penghapusan di sisi Admin hanya menyembunyikan percakapan; pemiliknya tetap melihatnya.
  if (objectType === "conversation") return { ikon: "eye-off", kalimat: "menyembunyikan percakapan pengguna" };
  return { ikon: "trash-2", kalimat: `menghapus ${YANG_DIHAPUS[objectType] ?? objectType}` };
}

function keteranganTampil({ action, keterangan }: EntriAudit): string | null {
  if (!keterangan) return null;
  if (action === "BUKA_PERCAKAPAN") return `Alasan: ${keterangan}`;
  // Pengindeks mencatat kode, misalnya "tanda-tangan-tidak-valid".
  if (action === "GAGAL_VERIFIKASI") return keterangan.replaceAll("-", " ");
  return keterangan;
}

/** Satu entri dalam bahasa sehari-hari; kode aslinya tetap ditampilkan halaman di rinciannya. */
export function uraikanAudit(entri: EntriAudit): Tindakan & { keterangan: string | null } {
  return { ...tindakan(entri), keterangan: keteranganTampil(entri) };
}

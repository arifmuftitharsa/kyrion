// Klien POST /v1/tanya. Tidak mencatat log; token, pertanyaan, jawaban, dan galat asli tidak diteruskan.
import "server-only";
import { muatKonfigurasiAsisten, type KonfigurasiAsisten } from "./konfigurasi";
import { skemaPermintaanTanya, skemaResponsTanya, type PermintaanTanya, type ResponsTanya } from "./kontrak";

export const BATAS_WAKTU_MS = 45_000; // di atas batas internal services/ai (40 detik)

export type KodeGalatAsisten =
  | "kuota_habis"
  | "layanan_sibuk"
  | "asisten_tidak_tersedia"
  | "waktu_habis"
  | "permintaan_tidak_valid"
  | "tidak_sah"
  | "jaringan"
  | "respons_tidak_valid";

export type HasilTanya = { ok: true; respons: ResponsTanya } | { ok: false; kode: KodeGalatAsisten };

function gagal(kode: KodeGalatAsisten): HasilTanya {
  return { ok: false, kode };
}

function uraiJson(isi: string): unknown {
  try {
    return JSON.parse(isi);
  } catch {
    return undefined;
  }
}

function kodeDariStatus(status: number, badan: unknown): KodeGalatAsisten {
  switch (status) {
    case 400:
      return "permintaan_tidak_valid";
    case 401:
      return "tidak_sah";
    case 429:
      return "kuota_habis";
    case 504:
      return "waktu_habis";
    case 503:
      return (badan as { kode?: unknown } | null | undefined)?.kode === "layanan_sibuk"
        ? "layanan_sibuk"
        : "asisten_tidak_tersedia";
    default:
      return "asisten_tidak_tersedia";
  }
}

export async function tanyaAsisten(permintaan: PermintaanTanya): Promise<HasilTanya> {
  const keluar = skemaPermintaanTanya.safeParse(permintaan);
  if (!keluar.success) return gagal("permintaan_tidak_valid");

  let konfigurasi: KonfigurasiAsisten;
  try {
    konfigurasi = muatKonfigurasiAsisten(process.env);
  } catch {
    return gagal("tidak_sah");
  }

  const signal = AbortSignal.timeout(BATAS_WAKTU_MS);
  let status: number;
  let isi: string;
  try {
    const respons = await fetch(konfigurasi.urlTanya, {
      method: "POST",
      headers: { Authorization: `Bearer ${konfigurasi.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(keluar.data),
      signal,
      cache: "no-store",
      redirect: "error", // header Authorization dan pertanyaan tidak boleh ikut ke alamat lain
    });
    status = respons.status;
    isi = await respons.text();
  } catch {
    return gagal(signal.aborted ? "waktu_habis" : "jaringan");
  }

  const badan = uraiJson(isi);
  if (status !== 200) return gagal(kodeDariStatus(status, badan));
  const masuk = skemaResponsTanya.safeParse(badan);
  return masuk.success ? { ok: true, respons: masuk.data } : gagal("respons_tidak_valid");
}

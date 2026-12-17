// Konfigurasi klien asisten. Pasangan services/ai/kyrion_asisten/konfigurasi.py: aturan NAMA atau
// NAMA_FILE dan panjang token harus sama. Pesan galat hanya memuat nama variabel.
import "server-only";
import { readFileSync } from "node:fs";

export const PANJANG_TOKEN_MIN = 32;

export class GalatKonfigurasiAsisten extends Error {
  constructor(pesan: string) {
    super(pesan);
    this.name = "GalatKonfigurasiAsisten";
  }
}

export interface KonfigurasiAsisten {
  urlTanya: string;
  token: string;
}

type Env = Readonly<Record<string, string | undefined>>;

function bacaRahasia(env: Env, nama: string): string {
  const langsung = env[nama]?.trim() ?? "";
  const lokasi = env[`${nama}_FILE`]?.trim() ?? "";
  if (langsung && lokasi) {
    throw new GalatKonfigurasiAsisten(`${nama} dan ${nama}_FILE diisi bersamaan; pilih satu`);
  }
  let nilai = langsung;
  if (lokasi) {
    try {
      nilai = readFileSync(/* turbopackIgnore: true */ lokasi, "utf8").trim();
    } catch {
      throw new GalatKonfigurasiAsisten(`${nama}_FILE tidak dapat dibaca`);
    }
  }
  if (!nilai) throw new GalatKonfigurasiAsisten(`${nama} belum diisi`);
  return nilai;
}

function bacaUrlTanya(env: Env): string {
  const nilai = env.KYRION_AI_URL?.trim() ?? "";
  if (!URL.canParse(nilai) || !["http:", "https:"].includes(new URL(nilai).protocol)) {
    throw new GalatKonfigurasiAsisten("KYRION_AI_URL harus URL http atau https yang valid");
  }
  return `${nilai.replace(/\/+$/, "")}/v1/tanya`;
}

export function muatKonfigurasiAsisten(env: Env): KonfigurasiAsisten {
  const urlTanya = bacaUrlTanya(env);
  const token = bacaRahasia(env, "KYRION_AI_TOKEN");
  if (token.length < PANJANG_TOKEN_MIN) {
    throw new GalatKonfigurasiAsisten(`KYRION_AI_TOKEN minimal ${PANJANG_TOKEN_MIN} karakter`);
  }
  return { urlTanya, token };
}

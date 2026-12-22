import { vi } from "vitest";

vi.mock("server-only", () => ({}));

const DATABASE_UJI = "kyrion_uji";

// URL.canParse mencegah galat parser membawa URL (berisi kata sandi) ke keluaran.
function namaDatabase(url: string | undefined): string | undefined {
  return url && URL.canParse(url) ? new URL(url).pathname.slice(1) : undefined;
}

// Uji integrasi menghapus baris, jadi hanya boleh jalan pada database uji.
for (const nama of ["DATABASE_URL", "KYRION_UJI_DB_URL", "KYRION_TEST_DATABASE_URL"]) {
  if (namaDatabase(process.env[nama]) !== DATABASE_UJI) {
    throw new Error(`${nama} harus menunjuk database ${DATABASE_UJI}. Periksa .env.test.`);
  }
}

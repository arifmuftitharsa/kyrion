// DATA SINTETIS untuk uji. Impor relatif agar bisa dipakai tsx, Vitest, dan Playwright.

// Domain kampus asli karena endpoint OTP menolak domain lain; awalan "uji-e2e-" menandai akun fiktif.
const DOMAIN_UJI = "student.universitaspertamina.ac.id";

const idUji = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function akun(n: number, peran: string, role: "ADMIN" | "SIVITAS") {
  const name = `uji-e2e-${peran}`;
  return { id: idUji(n), email: `${name}@${DOMAIN_UJI}`, name, role, isActive: true, emailVerified: true };
}

export function akunUji() {
  return {
    admin: akun(1, "admin", "ADMIN"),
    sivitasA: akun(2, "sivitas-a", "SIVITAS"),
    sivitasB: akun(3, "sivitas-b", "SIVITAS"),
  };
}

function versi(n: number, versionNumber: string, effectiveDate: string) {
  return { id: idUji(n), versionNumber, effectiveDate, status: "SAH" as const };
}

export function percakapanUji() {
  const { sivitasA, sivitasB } = akunUji();
  return {
    milikA: { id: idUji(41), ownerId: sivitasA.id, title: "Percakapan uji A" },
    milikB: { id: idUji(42), ownerId: sivitasB.id, title: "Percakapan uji B" },
  };
}

export function regulasiUji() {
  return {
    id: idUji(10),
    slug: "regulasi-uji",
    name: "Regulasi Uji",
    description: "[DATA SINTETIS] Regulasi fiktif untuk uji E2E.",
    category: { id: idUji(20), name: "Kategori Uji", slug: "kategori-uji" },
    versi: {
      lama: versi(31, "1", "2024-01-01"),
      berlaku: versi(32, "2", "2025-01-01"),
      mendatang: versi(33, "3", "2099-01-01"),
    },
  };
}

// Kesetaraan findEffectiveVersion (TS) dan versi_berlaku_pada (SQL) lewat satu berkas kasus bersama
// (testdata/versi-berlaku.json; pytest di services/ai membaca berkas yang sama). Impor relatif: tanpa alias "@/".
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { VersionStatus } from "../types";
import { findEffectiveVersion } from "./versi";

interface VersiKasus {
  id: string;
  status: VersionStatus;
  effective_date: string;
  created_at: string;
}
interface Kasus {
  nama: string;
  versi: VersiKasus[];
  tanggal: string;
  harapan: string | null;
}

const { kasus } = JSON.parse(
  readFileSync(new URL("../../../../testdata/versi-berlaku.json", import.meta.url), "utf8"),
) as { kasus: Kasus[] };

describe("versi-berlaku.json (sisi TS)", () => {
  it("berkas memuat kasus", () => {
    expect(kasus.length).toBeGreaterThanOrEqual(8);
  });

  it.each(kasus.map((k) => [k.nama, k] as const))("%s", (_nama, k) => {
    // Urutan sama dengan lib/data (effectiveDate desc, createdAt desc); string ISO terurut leksikografis.
    const terurut = k.versi
      .map((v) => ({ id: v.id, status: v.status, effectiveDate: v.effective_date, createdAt: v.created_at }))
      .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate) || b.createdAt.localeCompare(a.createdAt));
    expect(findEffectiveVersion(terurut, k.tanggal)?.id ?? null).toBe(k.harapan);
  });
});

// Sisi SQL: hanya bila KYRION_TEST_DATABASE_URL diisi (DB uji yang sudah bermigrasi; semua baris di-ROLLBACK).
const urlUji = process.env.KYRION_TEST_DATABASE_URL;

class Rollback extends Error {}

describe.skipIf(!urlUji)("versi-berlaku.json (sisi SQL, versi_berlaku_pada)", () => {
  it.each(kasus.map((k) => [k.nama, k] as const))("%s", async (_nama, k) => {
    const { PrismaPg } = await import("@prisma/adapter-pg");
    const { PrismaClient } = await import("../../generated/prisma/client");
    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: urlUji }) });
    let hasil: string | null | undefined;
    try {
      await prisma
        .$transaction(async (tx) => {
          const [kat] = await tx.$queryRaw<{ id: string }[]>`
            INSERT INTO categories (name, slug) VALUES ('Uji kasus bersama', 'uji-kasus-bersama') RETURNING id`;
          const [reg] = await tx.$queryRaw<{ id: string }[]>`
            INSERT INTO regulations (slug, name, category_id) VALUES ('uji-kasus-bersama', 'Uji', ${kat.id}::uuid) RETURNING id`;
          const labelDariId = new Map<string, string>();
          for (const v of k.versi) {
            const [baris] = await tx.$queryRaw<{ id: string }[]>`
              INSERT INTO versions (regulation_id, version_number, effective_date, status, created_at)
              VALUES (${reg.id}::uuid, ${v.id}, ${v.effective_date}::date, ${v.status}::version_status, ${v.created_at}::timestamptz)
              RETURNING id`;
            labelDariId.set(baris.id, v.id);
          }
          const [sel] = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM versi_berlaku_pada(${reg.id}::uuid, ${k.tanggal}::date)`;
          hasil = sel ? (labelDariId.get(sel.id) ?? null) : null;
          throw new Rollback();
        })
        .catch((e: unknown) => {
          if (!(e instanceof Rollback)) throw e;
        });
    } finally {
      await prisma.$disconnect();
    }
    expect(hasil).toBe(k.harapan);
  });
});

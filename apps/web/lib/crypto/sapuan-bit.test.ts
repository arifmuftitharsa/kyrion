import { createPrivateKey, createPublicKey } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fingerprint } from "./fingerprint";
import type { DataVersiTerlindung } from "./kanonis";
import { tambahKunciAktif } from "./keyring";
import { buatTagVersi } from "./mac";
import { idKunci } from "./tanda-tangan";
import { tandatanganiPengesahan } from "./tanda-tangan-pengesahan";
import { IntegritasGagal, periksaIntegritasVersi } from "./verifikasi";
import { verifikasiBerkas } from "./verifikasi-pengesahan";

// KR-02: setiap bit PDF, tag, dan tanda tangan dibalik satu per satu; semuanya harus ditolak.
// PDF dan tag lewat pemeriksaan yang dipakai unduhan, tanda tangan lewat pemeriksaan Verify file.
// Batas: hanya perubahan satu bit pada satu contoh data, jadi bukan bukti algoritmanya tahan pemalsuan.

// DATA SINTETIS dan tetap, supaya hasilnya sama setiap kali dijalankan. Bukan kunci Kyrion.
const KUNCI_INDUK = Uint8Array.from({ length: 32 }, (_, i) => i);
const SEED_RFC_8032_TEST_1 = "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60";
const PREFIX_PKCS8 = "302e020100300506032b657004220420";
const KUNCI_PRIVAT = createPrivateKey({
  key: Buffer.from(PREFIX_PKCS8 + SEED_RFC_8032_TEST_1, "hex"),
  format: "der",
  type: "pkcs8",
});
const KUNCI_PUBLIK = createPublicKey(KUNCI_PRIVAT).export({ type: "spki", format: "der" });
const ID_KUNCI = idKunci(KUNCI_PUBLIK);
const KUNCI_DIBUAT = new Date("2026-01-01T00:00:00.000Z");

const PDF = new TextEncoder().encode("%PDF-1.7 DATA SINTETIS: isi berkas asli");
const VERSI: DataVersiTerlindung = {
  id: "0198a3a0-0000-7000-8000-000000000001",
  regulationId: "0198a3a0-0000-7000-8000-000000000002",
  versionNumber: "2026/1",
  effectiveDate: "2026-01-01",
  fileSha256: fingerprint(PDF),
  fileName: "sintetis.pdf",
  fileSize: PDF.length,
};
const AWALAN_TAG = "v1$";
const TAG = buatTagVersi(KUNCI_INDUK, VERSI);
const PENGESAHAN = {
  approvedById: "0198a3a0-0000-7000-8000-000000000003",
  approvedAt: new Date("2026-03-03T00:00:00.000Z"),
};
const TANDA_TANGAN = tandatanganiPengesahan({
  penandatangan: { kunciPrivat: KUNCI_PRIVAT, idKunci: ID_KUNCI },
  versi: VERSI,
  ...PENGESAHAN,
});

/** Hanya IntegritasGagal yang dihitung sebagai penolakan; galat lain diteruskan supaya ujinya gagal. */
function lolosIntegritas(bytes: Uint8Array, tag: string): boolean {
  try {
    periksaIntegritasVersi({ kunciInduk: KUNCI_INDUK, data: VERSI, tag, bytes });
    return true;
  } catch (galat) {
    if (galat instanceof IntegritasGagal) return false;
    throw galat;
  }
}

function alasanVerifyFile(signature: Uint8Array): string {
  const [hasil] = verifikasiBerkas({
    bytes: PDF,
    kandidat: [
      {
        ...VERSI,
        ...PENGESAHAN,
        namaRegulasi: "Peraturan Sintetis",
        effectiveDate: new Date(VERSI.effectiveDate),
        status: "SAH",
        integrityTag: TAG,
        signature,
        signingKeyId: ID_KUNCI,
      },
    ],
    kunciInduk: KUNCI_INDUK,
    keyring: tambahKunciAktif({ versi: 1, kunci: [] }, KUNCI_PUBLIK, KUNCI_DIBUAT),
    kunciDb: [
      {
        id: ID_KUNCI,
        publicKey: KUNCI_PUBLIK,
        status: "AKTIF",
        createdAt: KUNCI_DIBUAT,
        rotatedAt: null,
        revokedAt: null,
      },
    ],
    saudara: [{ id: VERSI.id, regulationId: VERSI.regulationId, status: "SAH", effectiveDate: VERSI.effectiveDate }],
    hariIni: "2026-07-01",
  });
  return hasil.alasan;
}

/** Hasil pemeriksaan untuk setiap varian yang tepat satu bitnya dibalik. */
function sapuBit<T>(asli: Uint8Array, periksa: (varian: Uint8Array) => T): T[] {
  return Array.from({ length: asli.length * 8 }, (_, bit) => {
    const varian = Uint8Array.from(asli);
    varian[Math.floor(bit / 8)] ^= 1 << (bit % 8);
    return periksa(varian);
  });
}

describe("KR-02 sapuan bit", () => {
  it("PDF: data asli diterima, lalu 312 varian satu bit semuanya ditolak", () => {
    const periksa = (bytes: Uint8Array) => lolosIntegritas(bytes, TAG);
    expect(periksa(PDF)).toBe(true);
    expect(sapuBit(PDF, periksa)).toEqual(Array(312).fill(false));
  });

  // Yang dibalik ke-32 byte HMAC-nya, lalu ditulis lagi sebagai hex. Bentuk tag tetap sah,
  // jadi yang menolak perbandingan HMAC, bukan pemeriksaan format.
  it("tag HMAC: data asli diterima, lalu 256 varian satu bit semuanya ditolak", () => {
    const hmac = Buffer.from(TAG.slice(AWALAN_TAG.length), "hex");
    const periksa = (bytes: Uint8Array) => lolosIntegritas(PDF, AWALAN_TAG + Buffer.from(bytes).toString("hex"));
    expect(periksa(hmac)).toBe(true);
    expect(sapuBit(hmac, periksa)).toEqual(Array(256).fill(false));
  });

  it("tanda tangan: data asli diterima, lalu 512 varian satu bit semuanya ditolak", () => {
    expect(alasanVerifyFile(TANDA_TANGAN)).toBe("berlaku");
    expect(sapuBit(TANDA_TANGAN, alasanVerifyFile)).toEqual(Array(512).fill("tanda-tangan-tidak-valid"));
  });
});

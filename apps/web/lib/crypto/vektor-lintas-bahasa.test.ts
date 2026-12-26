import { createPrivateKey, createPublicKey, type KeyObject } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fingerprint } from "./fingerprint";
import { kanonisasiVersi, type DataVersiTerlindung } from "./kanonis";
import {
  cabutKunci,
  putarKunci,
  tambahKunciAktif,
  kunciBolehMemverifikasi,
  type EntriKunci,
  type Keyring,
} from "./keyring";
import { buatTagVersi, turunkanKunciMac } from "./mac";
import { statusKeyringKePrisma } from "./operasi-kunci";
import { bangunPayloadPengesahan } from "./payload-pengesahan";
import { idKunci, tandatangani, verifikasiTandaTangan } from "./tanda-tangan";
import {
  verifikasiBerkas,
  type BarisKunciDb,
  type KandidatVersi,
  type MasukanVerifikasi,
} from "./verifikasi-pengesahan";

// Vektor uji lintas bahasa untuk services/ai (indexer Python). Sumber kebenaran: kode TS.
// Berkas JSON di repo harus sama persis dengan keluaran uji ini; ubah dengan
//   KYRION_TULIS_VEKTOR=1 npm --prefix apps/web test -- vektor-lintas-bahasa
// DATA SINTETIS: semua kunci di bawah kunci uji publik/sintetis, BUKAN kunci Kyrion sungguhan.

const BERKAS_VEKTOR = fileURLToPath(
  new URL("../../../../services/ai/tests/vektor/pengesahan-v1.json", import.meta.url),
);

const PREFIX_PKCS8 = "302e020100300506032b657004220420";
const SEED_1 = "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60"; // RFC 8032 TEST 1
const SEED_2 = "4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb"; // seed sintetis kedua
const KUNCI_INDUK = Buffer.from(Array.from({ length: 32 }, (_, i) => i)); // 00 01 ... 1f

const kunciPrivat = (seed: string): KeyObject =>
  createPrivateKey({ key: Buffer.from(PREFIX_PKCS8 + seed, "hex"), format: "der", type: "pkcs8" });
const publikDer = (k: KeyObject): Buffer => createPublicKey(k).export({ type: "spki", format: "der" });

const PRIV_1 = kunciPrivat(SEED_1);
const PRIV_2 = kunciPrivat(SEED_2);
const PUB_1 = publikDer(PRIV_1);
const PUB_2 = publikDer(PRIV_2);
const ID_1 = idKunci(PUB_1);
const ID_2 = idKunci(PUB_2);

const T0 = new Date("2026-01-01T00:00:00.000Z");
const T1 = new Date("2026-02-01T00:00:00.000Z");
const T2 = new Date("2026-03-01T00:00:00.000Z");
const ms = (d: Date, n: number) => new Date(d.getTime() + n);

const KEYRING_AKTIF: Keyring = tambahKunciAktif({ versi: 1, kunci: [] }, PUB_1, T0);
const KEYRING_ROTASI: Keyring = putarKunci(KEYRING_AKTIF, PUB_2, T1);
const KEYRING_CABUT: Keyring = cabutKunci(KEYRING_AKTIF, ID_1, T2);

const ID_VERSI = "0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b";
const ID_REGULASI = "0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c";
const ID_PENGESAH = "0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2d";
const BYTES_BERKAS = Buffer.from("%PDF-1.4\nDATA SINTETIS\n", "utf8");
const APPROVED_AT = new Date("2026-02-01T10:20:30.123Z");

const dasarData = (ubah: Partial<DataVersiTerlindung> = {}): DataVersiTerlindung => ({
  id: ID_VERSI,
  regulationId: ID_REGULASI,
  versionNumber: "1.0",
  effectiveDate: "2026-01-15",
  fileSha256: fingerprint(BYTES_BERKAS),
  fileName: "peraturan-sintetis.pdf",
  fileSize: BYTES_BERKAS.byteLength,
  ...ubah,
});

const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
const iso = (d: Date | null) => (d === null ? null : d.toISOString());

function barisDb(e: EntriKunci): BarisKunciDb {
  return {
    id: e.id,
    publicKey: Buffer.from(e.kunciPublik, "base64"),
    status: statusKeyringKePrisma(e.status),
    createdAt: new Date(e.dibuatPada),
    rotatedAt: e.dirotasiPada === null ? null : new Date(e.dirotasiPada),
    revokedAt: e.dicabutPada === null ? null : new Date(e.dicabutPada),
  };
}

// ---- kanonisasi ----
const KASUS_KANONIS: { nama: string; masukan: DataVersiTerlindung }[] = [
  { nama: "dasar", masukan: dasarData() },
  { nama: "nama berkas NFC (é tunggal)", masukan: dasarData({ fileName: "café.pdf" }) },
  { nama: "nama berkas dekomposisi (e + U+0301), hasil sama dengan NFC", masukan: dasarData({ fileName: "café.pdf" }) },
  { nama: "nama berkas di luar BMP", masukan: dasarData({ fileName: "\u{1F4C4}-dokumen.pdf" }) },
  { nama: "nomor versi multibita", masukan: dasarData({ versionNumber: "2.0-ßé" }) },
  { nama: "fileSize 0", masukan: dasarData({ fileSize: 0 }) },
  { nama: "fileSize terbesar yang aman", masukan: dasarData({ fileSize: Number.MAX_SAFE_INTEGER }) },
  { nama: "ID UUID v7 lain", masukan: dasarData({ id: "0190ffff-ffff-7fff-bfff-ffffffffffff" }) },
];

const KASUS_KANONIS_TOLAK: { nama: string; masukan: DataVersiTerlindung; field: string }[] = [
  { nama: "id bukan UUID", masukan: dasarData({ id: "bukan-uuid" }), field: "id" },
  { nama: "UUID huruf besar", masukan: dasarData({ id: ID_VERSI.toUpperCase() }), field: "id" },
  { nama: "tanggal mustahil", masukan: dasarData({ effectiveDate: "2026-02-30" }), field: "effectiveDate" },
  { nama: "sidik bukan hex huruf kecil", masukan: dasarData({ fileSha256: "A".repeat(64) }), field: "fileSha256" },
  { nama: "fileSize negatif", masukan: dasarData({ fileSize: -1 }), field: "fileSize" },
  { nama: "surrogate yatim di nama berkas", masukan: dasarData({ fileName: "a\ud800.pdf" }), field: "fileName" },
  { nama: "surrogate yatim di nomor versi", masukan: dasarData({ versionNumber: "\udc00" }), field: "versionNumber" },
];

function fieldGalat(masukan: DataVersiTerlindung): string {
  try {
    kanonisasiVersi(masukan);
  } catch (e) {
    return String((e as Error).message).replace("Field tidak sah: ", "");
  }
  throw new Error("kanonisasi seharusnya menolak");
}

// ---- pengesahan (payload, tag, tanda tangan) ----
const KASUS_PENGESAHAN: { nama: string; data: DataVersiTerlindung; approvedAt: Date }[] = [
  { nama: "dasar", data: dasarData(), approvedAt: APPROVED_AT },
  { nama: "milidetik .000", data: dasarData(), approvedAt: new Date("2026-02-01T10:20:30.000Z") },
  { nama: "milidetik .999", data: dasarData(), approvedAt: new Date("2026-02-01T10:20:30.999Z") },
  { nama: "nama berkas dekomposisi", data: dasarData({ fileName: "café.pdf" }), approvedAt: APPROVED_AT },
  { nama: "nama berkas di luar BMP", data: dasarData({ fileName: "\u{1F4C4}.pdf" }), approvedAt: APPROVED_AT },
  { nama: "fileSize 0", data: dasarData({ fileSize: 0 }), approvedAt: APPROVED_AT },
];

function vektorPengesahan(k: (typeof KASUS_PENGESAHAN)[number]) {
  const payload = bangunPayloadPengesahan({
    ...k.data,
    approvedById: ID_PENGESAH,
    approvedAt: k.approvedAt,
    signingKeyId: ID_1,
  });
  const tanda = tandatangani(payload, PRIV_1);
  const tanda2 = Buffer.from(tanda);
  tanda2[63] ^= 1;
  const payloadUbah = Buffer.from(payload);
  payloadUbah[payloadUbah.length - 1] ^= 1;
  expect(verifikasiTandaTangan(payload, tanda, PUB_1)).toBe(true);
  expect(verifikasiTandaTangan(payload, tanda2, PUB_1)).toBe(false);
  expect(verifikasiTandaTangan(payloadUbah, tanda, PUB_1)).toBe(false);
  expect(verifikasiTandaTangan(payload, tanda, PUB_2)).toBe(false);
  return {
    nama: k.nama,
    masukan: { ...k.data, approvedById: ID_PENGESAH, approvedAt: iso(k.approvedAt), signingKeyId: ID_1 },
    kanonis_hex: hex(kanonisasiVersi(k.data)),
    payload_hex: hex(payload),
    tag: buatTagVersi(KUNCI_INDUK, k.data),
    signature_hex: hex(tanda),
    signature_diubah_1_bita_hex: hex(tanda2),
    payload_diubah_1_bita_hex: hex(payloadUbah),
  };
}

// ---- kunci boleh memverifikasi ----
const KASUS_KUNCI_BOLEH: { nama: string; entri: EntriKunci; approvedAt: Date }[] = [
  { nama: "aktif tepat di dibuatPada", entri: KEYRING_AKTIF.kunci[0], approvedAt: T0 },
  { nama: "aktif 1 ms sebelum dibuatPada", entri: KEYRING_AKTIF.kunci[0], approvedAt: ms(T0, -1) },
  { nama: "dirotasi tepat di dirotasiPada", entri: KEYRING_ROTASI.kunci[0], approvedAt: T1 },
  { nama: "dirotasi 1 ms sesudah dirotasiPada", entri: KEYRING_ROTASI.kunci[0], approvedAt: ms(T1, 1) },
  { nama: "dirotasi 1 ms sebelum dibuatPada", entri: KEYRING_ROTASI.kunci[0], approvedAt: ms(T0, -1) },
  { nama: "dicabut", entri: KEYRING_CABUT.kunci[0], approvedAt: T1 },
];

// ---- verifikasi lengkap (urutan periksaKandidat di verifikasi-pengesahan.ts) ----
interface Kasus {
  bytes: Buffer;
  kandidat: KandidatVersi;
  keyring: Keyring;
  kunciDb: BarisKunciDb[];
}

function kasusDasar(
  opsi: { approvedAt?: Date; keyring?: Keyring; penanda?: KeyObject; idPenanda?: string } = {},
): Kasus {
  const approvedAt = opsi.approvedAt ?? APPROVED_AT;
  const keyring = opsi.keyring ?? KEYRING_AKTIF;
  const idPenanda = opsi.idPenanda ?? ID_1;
  const data = dasarData();
  const payload = bangunPayloadPengesahan({ ...data, approvedById: ID_PENGESAH, approvedAt, signingKeyId: idPenanda });
  return {
    bytes: Buffer.from(BYTES_BERKAS),
    kandidat: {
      id: data.id,
      regulationId: data.regulationId,
      namaRegulasi: "Peraturan Sintetis",
      versionNumber: data.versionNumber,
      effectiveDate: new Date(`${data.effectiveDate}T00:00:00Z`),
      status: "SAH",
      fileSha256: data.fileSha256,
      fileName: data.fileName,
      fileSize: data.fileSize,
      integrityTag: buatTagVersi(KUNCI_INDUK, data),
      signature: tandatangani(payload, opsi.penanda ?? PRIV_1),
      signingKeyId: idPenanda,
      approvedById: ID_PENGESAH,
      approvedAt,
    },
    keyring,
    kunciDb: keyring.kunci.map(barisDb),
  };
}

const ubahDb = (k: Kasus, id: string, ubah: Partial<BarisKunciDb>): Kasus => ({
  ...k,
  kunciDb: k.kunciDb.map((b) => (b.id === id ? { ...b, ...ubah } : b)),
});

const KASUS_VERIFIKASI: { nama: string; kasus: Kasus; alasan: string | null }[] = [
  { nama: "positif: sah", kasus: kasusDasar(), alasan: null },
  {
    nama: "positif: kunci dirotasi, approvedAt tepat di dirotasiPada",
    kasus: kasusDasar({ keyring: KEYRING_ROTASI, approvedAt: T1 }),
    alasan: null,
  },
  (() => {
    const k = kasusDasar();
    k.bytes[0] ^= 1;
    return { nama: "berkas diubah satu bita", kasus: k, alasan: "integritas-gagal" };
  })(),
  (() => {
    const k = kasusDasar();
    return {
      nama: "tag integritas kosong",
      kasus: { ...k, kandidat: { ...k.kandidat, integrityTag: null } },
      alasan: "integritas-gagal",
    };
  })(),
  (() => {
    const k = kasusDasar();
    const tagLain = buatTagVersi(Buffer.alloc(32, 7), dasarData());
    return {
      nama: "tag dari kunci induk lain",
      kasus: { ...k, kandidat: { ...k.kandidat, integrityTag: tagLain } },
      alasan: "integritas-gagal",
    };
  })(),
  (() => {
    const k = kasusDasar();
    return {
      nama: "versi seed: tanpa berkas (sidik, nama, ukuran null)",
      kasus: {
        ...k,
        kandidat: {
          ...k.kandidat,
          fileSha256: null,
          fileName: null,
          fileSize: null,
          integrityTag: null,
          signature: null,
          signingKeyId: null,
          approvedById: null,
          approvedAt: null,
        },
      },
      alasan: "integritas-gagal",
    };
  })(),
  (() => {
    const k = kasusDasar();
    return {
      nama: "tanpa tanda tangan",
      kasus: { ...k, kandidat: { ...k.kandidat, signature: null } },
      alasan: "tanpa-tanda-tangan",
    };
  })(),
  {
    nama: "kunci tidak ada di keyring",
    kasus: { ...kasusDasar(), keyring: { versi: 1, kunci: [] } },
    alasan: "kunci-tidak-sinkron",
  },
  { nama: "kunci tidak ada di tabel", kasus: { ...kasusDasar(), kunciDb: [] }, alasan: "kunci-tidak-sinkron" },
  {
    nama: "kunci publik tabel beda",
    kasus: ubahDb(kasusDasar(), ID_1, { publicKey: PUB_2 }),
    alasan: "kunci-tidak-sinkron",
  },
  {
    nama: "status tabel beda",
    kasus: ubahDb(kasusDasar(), ID_1, { status: "DIROTASI" }),
    alasan: "kunci-tidak-sinkron",
  },
  {
    nama: "createdAt tabel beda 1 ms",
    kasus: ubahDb(kasusDasar(), ID_1, { createdAt: ms(T0, 1) }),
    alasan: "kunci-tidak-sinkron",
  },
  {
    nama: "rotatedAt tabel beda 1 ms",
    kasus: ubahDb(kasusDasar({ keyring: KEYRING_ROTASI, approvedAt: T0 }), ID_1, { rotatedAt: ms(T1, 1) }),
    alasan: "kunci-tidak-sinkron",
  },
  { nama: "kunci dicabut", kasus: kasusDasar({ keyring: KEYRING_CABUT, approvedAt: T1 }), alasan: "kunci-dicabut" },
  {
    nama: "approvedAt 1 ms setelah dirotasiPada",
    kasus: kasusDasar({ keyring: KEYRING_ROTASI, approvedAt: ms(T1, 1) }),
    alasan: "kunci-dirotasi-sebelum-penandatanganan",
  },
  {
    nama: "approvedAt 1 ms sebelum dibuatPada",
    kasus: kasusDasar({ approvedAt: ms(T0, -1) }),
    alasan: "kunci-sebelum-dibuat",
  },
  (() => {
    const k = kasusDasar();
    const tanda = Buffer.from(k.kandidat.signature!);
    tanda[63] ^= 1;
    return {
      nama: "tanda tangan diubah 1 bita",
      kasus: { ...k, kandidat: { ...k.kandidat, signature: tanda } },
      alasan: "tanda-tangan-tidak-valid",
    };
  })(),
  (() => {
    const k = kasusDasar();
    return {
      nama: "tanda tangan dari kunci lain dengan ID kunci pertama",
      kasus: { ...k, kandidat: { ...k.kandidat, signature: kasusDasar({ penanda: PRIV_2 }).kandidat.signature } },
      alasan: "tanda-tangan-tidak-valid",
    };
  })(),
  (() => {
    const k = kasusDasar();
    return {
      nama: "pengesah di baris beda dari yang ditandatangani",
      kasus: { ...k, kandidat: { ...k.kandidat, approvedById: "0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a99" } },
      alasan: "tanda-tangan-tidak-valid",
    };
  })(),
  (() => {
    const k = kasusDasar();
    return {
      nama: "approvedAt di baris beda 1 ms dari yang ditandatangani",
      kasus: { ...k, kandidat: { ...k.kandidat, approvedAt: ms(APPROVED_AT, 1) } },
      alasan: "tanda-tangan-tidak-valid",
    };
  })(),
];

function masukanVerifikasi(k: Kasus): MasukanVerifikasi {
  return {
    bytes: k.bytes,
    kandidat: [k.kandidat],
    kunciInduk: KUNCI_INDUK,
    keyring: k.keyring,
    kunciDb: k.kunciDb,
    saudara: [{ id: k.kandidat.id, regulationId: k.kandidat.regulationId, status: "SAH", effectiveDate: "2026-01-15" }],
    hariIni: "2026-06-01",
  };
}

function serialKasus(nama: string, k: Kasus, alasan: string | null) {
  const hasil = verifikasiBerkas(masukanVerifikasi(k))[0];
  const alasanTs = hasil.hasil === "tidak-cocok" ? hasil.alasan : null;
  expect(alasanTs, nama).toBe(alasan);
  const c = k.kandidat;
  return {
    nama,
    masukan: {
      bytes_hex: hex(k.bytes),
      kandidat: {
        id: c.id,
        regulationId: c.regulationId,
        versionNumber: c.versionNumber,
        effectiveDate: c.effectiveDate.toISOString().slice(0, 10),
        status: c.status,
        fileSha256: c.fileSha256,
        fileName: c.fileName,
        fileSize: c.fileSize,
        integrityTag: c.integrityTag,
        signature_hex: c.signature === null ? null : hex(c.signature),
        signingKeyId: c.signingKeyId,
        approvedById: c.approvedById,
        approvedAt: iso(c.approvedAt),
      },
      keyring: k.keyring,
      kunci_db: k.kunciDb.map((b) => ({
        id: b.id,
        public_key_base64: Buffer.from(b.publicKey).toString("base64"),
        status: b.status,
        created_at: iso(b.createdAt),
        rotated_at: iso(b.rotatedAt),
        revoked_at: iso(b.revokedAt),
      })),
    },
    harapan: { lolos: alasan === null, alasan },
  };
}

function bangunVektor() {
  return {
    versi: 1,
    catatan:
      "DATA SINTETIS. Dihasilkan oleh apps/web/lib/crypto/vektor-lintas-bahasa.test.ts dari kode TS; jangan diedit tangan. Kunci di sini kunci uji (RFC 8032 TEST 1 dan seed sintetis), bukan kunci Kyrion.",
    kunci: {
      ed25519_1: { seed_hex: SEED_1, kunci_publik_spki_base64: PUB_1.toString("base64"), id: ID_1 },
      ed25519_2: { seed_hex: SEED_2, kunci_publik_spki_base64: PUB_2.toString("base64"), id: ID_2 },
      kunci_induk_hex: hex(KUNCI_INDUK),
      kunci_mac_hex: hex(turunkanKunciMac(KUNCI_INDUK)),
    },
    keyring: { aktif: KEYRING_AKTIF, rotasi: KEYRING_ROTASI, cabut: KEYRING_CABUT },
    kanonis: KASUS_KANONIS.map((k) => ({
      nama: k.nama,
      masukan: k.masukan,
      hasil_hex: hex(kanonisasiVersi(k.masukan)),
    })),
    kanonis_tolak: KASUS_KANONIS_TOLAK.map((k) => ({ nama: k.nama, masukan: k.masukan, field: fieldGalat(k.masukan) })),
    pengesahan: KASUS_PENGESAHAN.map(vektorPengesahan),
    kunci_boleh: KASUS_KUNCI_BOLEH.map((k) => {
      const h = kunciBolehMemverifikasi(k.entri, k.approvedAt);
      return {
        nama: k.nama,
        entri: k.entri,
        approvedAt: iso(k.approvedAt),
        boleh: h.boleh,
        alasan: h.boleh ? null : h.alasan,
      };
    }),
    verifikasi: KASUS_VERIFIKASI.map((k) => serialKasus(k.nama, k.kasus, k.alasan)),
  };
}

describe("vektor lintas bahasa (services/ai)", () => {
  const teks = `${JSON.stringify(bangunVektor(), null, 2)}\n`;

  if (process.env.KYRION_TULIS_VEKTOR === "1") {
    it("menulis berkas vektor", () => {
      mkdirSync(dirname(BERKAS_VEKTOR), { recursive: true });
      writeFileSync(BERKAS_VEKTOR, teks, "utf8");
    });
  } else {
    it("berkas vektor di repo sama persis dengan keluaran kode TS", () => {
      let ada: string;
      try {
        ada = readFileSync(BERKAS_VEKTOR, "utf8");
      } catch {
        throw new Error("Vektor belum ada; jalankan dengan KYRION_TULIS_VEKTOR=1");
      }
      expect(ada === teks, "services/ai/tests/vektor/pengesahan-v1.json menyimpang dari kode TS").toBe(true);
    });
  }

  it("seed RFC 8032 TEST 1 menghasilkan kunci publik RFC", () => {
    expect(hex(PUB_1)).toBe("302a300506032b6570032100d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a");
  });

  it("kunci MAC turunan 32 byte dan tag berformat v1$hex64", () => {
    expect(turunkanKunciMac(KUNCI_INDUK).byteLength).toBe(32);
    expect(buatTagVersi(KUNCI_INDUK, dasarData())).toMatch(/^v1\$[0-9a-f]{64}$/);
  });

  it("nama berkas NFC dan dekomposisi menghasilkan byte kanonis sama", () => {
    const a = kanonisasiVersi(dasarData({ fileName: "café.pdf" }));
    const b = kanonisasiVersi(dasarData({ fileName: "café.pdf" }));
    expect(a.equals(b)).toBe(true);
  });
});

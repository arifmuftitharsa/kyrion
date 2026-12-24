// Pengganti services/ai untuk uji peramban, dijalankan playwright.config.ts lewat tsx. Tidak ada model yang dipanggil:
// jawabannya ditentukan kata di pertanyaan, supaya setiap keadaan di layar asisten bisa diuji. DATA SINTETIS.
import { createServer } from "node:http";
import type { PermintaanTanya, ResponsTanya } from "../lib/asisten/kontrak";

const PORT = 3101;
const META = { model: "tiruan", panggilan_model: 0, durasi_ms: 1 };
const KOSONG = {
  pilihan: [],
  tanggal_pilihan: [],
  tanggal_acuan: null,
  sitasi: [],
  alasan: null,
  regulasi_belum_tersedia: [],
  meta: META,
} satisfies Partial<ResponsTanya>;

const sitasi = (heading: string): ResponsTanya["sitasi"][number] => ({
  jenis: "potongan",
  regulasi: "Prosedur Cuti Akademik",
  version_id: "00000000-0000-4000-8000-000000000501",
  versi: "2026",
  heading,
  chunk_id: "00000000-0000-4000-8000-000000000601",
  page_start: 4,
  page_end: 4,
  kutipan: "kutipan yang tidak pernah ditampilkan",
});

function jawab({ pertanyaan, tanggal_hari_ini, tanggal_dipilih }: PermintaanTanya): ResponsTanya {
  const tanggal = tanggal_dipilih ?? (pertanyaan.includes("1 Maret 2024") ? "2024-03-01" : null);

  if (!tanggal && pertanyaan.includes("yang dulu")) {
    return {
      ...KOSONG,
      status: "TANYA_BALIK",
      jawaban: "Untuk menentukan versi yang berlaku, sebutkan tanggal lengkapnya.",
      pilihan: ["Pakai versi yang berlaku hari ini", "Saya tulis tanggal lengkap"],
    };
  }
  if (!tanggal && pertanyaan.includes("2023/2024")) {
    return {
      ...KOSONG,
      status: "TANYA_BALIK",
      jawaban: "Maksudnya aturan yang berlaku pada tanggal mana?",
      pilihan: ["Hari ini", "Akhir 2023/2024 (31 Juli 2024)"],
      tanggal_pilihan: [tanggal_hari_ini, "2024-07-31"],
    };
  }
  if (pertanyaan.includes("makan")) {
    return {
      ...KOSONG,
      status: "TOLAK",
      jawaban: "Kyrion hanya menjawab pertanyaan tentang isi regulasi kampus.",
      alasan: "di_luar_cakupan",
    };
  }
  return {
    ...KOSONG,
    status: "JAWABAN",
    jawaban:
      "Cuti akademik bisa diajukan kalau ketiga syarat ini terpenuhi:\n1. Sudah menempuh paling sedikit dua semester.\n" +
      "2. Tidak punya tunggakan biaya pendidikan.\n3. Mendapat persetujuan dosen pembimbing akademik.\n\n" +
      "Pengajuan ditutup dua minggu sebelum semester dimulai.",
    sitasi: [sitasi("Pasal 4 Syarat Pengajuan"), sitasi("Pasal 6 Batas Waktu"), sitasi("Pasal 4 Syarat Pengajuan")],
    tanggal_acuan: tanggal ?? tanggal_hari_ini,
    regulasi_belum_tersedia: pertanyaan.includes("magang") ? ["Pedoman Magang Mahasiswa"] : [],
  };
}

createServer((permintaan, respons) => {
  let isi = "";
  permintaan.on("data", (potongan) => (isi += potongan));
  permintaan.on("end", () => {
    const masukan: PermintaanTanya = JSON.parse(isi);
    // Sambungan diputus, seperti layanan yang mati.
    if (masukan.pertanyaan.includes("asisten mati")) return respons.destroy();
    respons.setHeader("Content-Type", "application/json").end(JSON.stringify(jawab(masukan)));
  });
}).listen(PORT, "127.0.0.1");

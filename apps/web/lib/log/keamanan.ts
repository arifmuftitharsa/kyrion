export type DataKejadian = {
  login_gagal: { emailSamar?: string; alasan?: string; jalur?: string };
  akses_ditolak: { rute?: string; metode?: string; peran?: string; userId?: string };
  asisten_gagal: { permintaanId?: string; kode?: string };
  baca_percakapan_gagal: { userId?: string; kode?: string };
};

export type JenisKejadian = keyof DataKejadian;

const KUNCI_DIIZINKAN: { [J in JenisKejadian]: readonly (keyof DataKejadian[J])[] } = {
  login_gagal: ["emailSamar", "alasan", "jalur"],
  akses_ditolak: ["rute", "metode", "peran", "userId"],
  asisten_gagal: ["permintaanId", "kode"],
  baca_percakapan_gagal: ["userId", "kode"],
};

export function samarkanEmail(email: string): string {
  const at = email.indexOf("@");
  if (at < 0) return "***";
  return `${email.slice(0, 1)}***${email.slice(at)}`;
}

export function catatKejadian<J extends JenisKejadian>(jenis: J, data: DataKejadian[J]): void {
  const bersih: Record<string, unknown> = {};
  for (const kunci of KUNCI_DIIZINKAN[jenis]) {
    if (kunci in data) bersih[kunci as string] = data[kunci];
  }
  console.warn(JSON.stringify({ waktu: new Date().toISOString(), jenis, ...bersih }));
}

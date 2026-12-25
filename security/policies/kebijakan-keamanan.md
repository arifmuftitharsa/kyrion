# Kebijakan keamanan Kyrion v1.0

Berlaku sejak 25 Desember 2026. Pemilik dan penanggung jawab semua butir: Arif Mufti Tharsa. Ditinjau sebelum setiap rilis, atau sesudah insiden. Tiap butir bisa diperiksa dengan cara di kolom "Cara periksa". Jalur relatif terhadap akar repository.

| ID | Kebijakan | Cara periksa | Bukti terakhir | Risiko |
|---|---|---|---|---|
| P-K1 Akses | Akses ditolak secara bawaan; peran dibaca dari basis data tiap permintaan; akun baru selalu Sivitas | `apps/web/lib/akses/cakupan-guard.test.ts` lulus; `docs/evaluasi/alat/uji-keamanan.mjs` | `security/bukti/v1.0/31-a3-hak-akses-admin/` | R-03 |
| P-K2 Autentikasi | Kode 8 digit, 5 menit, 3 percobaan; alamat hanya domain kampus | Uji batas laju dengan XFF palsu berujung 429 | `security/bukti/v1.0/30-a2-batas-laju.txt` | R-14 |
| P-K3 Jaringan | Hanya 22 (satu alamat), 80, 443; TLS 1.2 ke atas; basis data tanpa port ke host | `nmap` dan `openssl s_client` | `security/bukti/v1.0/29-a1-jaringan-tls.txt` | R-09, R-10 |
| P-K4 Rahasia | Rahasia hanya lewat berkas di luar repository dan image; dirotasi bila terpapar, dan sebelum rilis besar | `docker inspect` tanpa nilai; `gitleaks git` bersih | `security/bukti/v1.0/24-rahasia-v1.0.txt`, `25-gitleaks-v1.0.txt` | R-11 |
| P-K5 Basis data | Aplikasi memakai peran tanpa hak DDL; `audit_logs` hanya tambah dan baca | `deploy/db/uji-negatif-peran.sh` | `security/bukti/v1.0/20-peran-db-v1.0.txt` | R-13 |
| P-K6 Cadangan | Harian, terenkripsi `age`, disimpan 14 hari, salinan di luar VM, uji pulih sebelum rilis | `restore-test.sh` gagal 0 | `security/bukti/v1.0/28-pemulihan-v1.0.txt` | R-12 |
| P-K7 Kerentanan | Image dipindai sebelum rilis. High dan Critical diperbaiki atau diterima tertulis dengan alasan: Critical paling lambat 7 hari, High 30 hari | Trivy (versi dipatok) | `security/bukti/v1.0/39-a5-trivy.txt` | R-08, R-17 |
| P-K8 Log dan respons | Log dalam UTC tanpa nilai rahasia atau email utuh; alert ditangani menurut playbook dan dicatat | Simulasi D-1 sampai D-3 mencapai Firing | `security/bukti/10-simulasi-D-*-serangan-v1.0.txt` | R-15 |
| P-K9 Pengujian | Uji hanya pada sistem milik sendiri dengan izin dan lingkup tertulis sebelum pengujian | Commit izin mendahului commit hasil | `security/asesmen-v1.0.md`, commit `cdd917d` | - |

## Rencana perbaikan berprioritas

Residual risk mengacu ke matriks di `security/risk-register.md` bagian "Pembaruan v1.0".

| Prioritas | Tindakan | Penanggung jawab | Tenggat | Menutup | Residual sesudahnya |
|---|---|---|---|---|---|
| 1 | Perbarui digest base image web (Node 24.24.0 atau lebih baru), bangun, pindai, dan pasang ulang | Arif | 24 Jan 2027 | F-01 | Temuan baru sejak pemindaian |
| 2 | Rotasi token Mailtrap staging, sebelum pull request Final Project. **Selesai 25 Desember 2026** (`../bukti/v1.0/42-rotasi-mailtrap.txt`) | Arif | 2 Jan 2027 | R-11 | Rahasia di memori proses |
| 3 | Pindahkan salinan cadangan dan kunci `age` ke media terpisah; rotasi kunci `age` di staging dan produksi sekaligus, karena penerimanya sama | Arif | 31 Jan 2027 | R-11, R-12 | Salinan manual |
| 4 | Faktor kedua untuk Admin | Arif | 28 Feb 2027 | R-14, S1 | Perangkat Admin dikuasai |
| 5 | Notifikasi alert ke luar Grafana dan log terpusat di produksi | Arif | 31 Mar 2027 | R-15 | Ambang tanpa baseline |
| 6 | CSP dengan nonce | Arif | 31 Mar 2027 | F-06 | - |
| 7 | Perbarui base image asisten; Prisma 8 bila stabil | Arif | 31 Mar 2027 | F-02, F-04, F-05 | Temuan yang belum ada perbaikannya |

Butir 1 dan 3 sampai 7 dikerjakan sesudah rilis, dan tidak mengubah kode v1.0 yang dibekukan.

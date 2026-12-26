# Analisis peringatan D-1..D-3

> Keadaan terbaru ada di [Pembaruan v1.0](#pembaruan-v10-uji-ulang-di-staging-25-desember-2026). Bagian sebelumnya adalah catatan pada tanggal penulisannya.

- Rilis: sec-0.3. Tanggal bukti: 2026-11-25, kecuali D-3 benign 2026-11-26 (semua waktu UTC). Sasaran: VM milik sendiri (192.168.56.101).
- Perintah penghasil bukti:
  - `.\deploy\uji\08-deteksi-uji.ps1` (uji query jendela 15 menit, tanpa ambang).
  - `.\deploy\uji\09-deteksi-pasang.ps1` (memuat rule alert ke Grafana).
  - `.\deploy\uji\10-deteksi-simulasi.ps1 -Skenario <D-n> -Mode <benign|serangan>` (hash commit di kepala bukti: `caa36eb`; D-3 benign: `9881ae2`).
- Berkas bukti ada di `bukti/`; definisi rule di `detection/`.

## Hasil per rule

Evaluasi rule tiap 1 menit, pending 1 menit (`detection/README.md`).

| | D-1 Tebakan OTP | D-2 Rute sensitif | D-3 Pemindaian port |
|---|---|---|---|
| Risiko | R-14 | R-03, R-15 | R-09, R-15 |
| Alert bila | > 10 non-2xx per `ip` | > 10 respons 401/403/404 per `ip` | > 3 DPT berbeda per `src` |
| Jendela | 5 menit | 5 menit | 5 menit |
| Lalu lintas benign | 3 POST sign-in OTP: 400=3 | 20 GET `/admin` (307) dan 3 POST approval (401) | nmap 2 port (9001, 9002), keduanya `filtered`, dan 1 GET `/` (307) |
| Hasil benign | tidak memicu (pantauan 241 detik, 0 transisi) | tidak memicu D-2 (pantauan 246 detik, 0 transisi) | tidak memicu D-3 (pantauan 254 detik, tidak ada instance yang berubah ke Firing); instance `src=192.168.56.1` muncul berstatus Normal |
| Lalu lintas serangan | 30 POST: 400=3, 429=27 | 15 POST approval: 401=15 | nmap 30 port (9001-9030), semua `filtered` |
| Pending: evaluasi / teramati | 07:42:30 / 07:42:33 | 07:54:30 / 07:55:08 | 08:15:30 / 08:15:42 |
| Firing: evaluasi / teramati | 07:43:30 / 07:43:43 | 07:55:30 / 07:55:38 | 08:16:30 / 08:16:42 |
| Bukti benign | `10-simulasi-D-1-benign.txt` | `10-simulasi-D-2-benign.txt` | `10-simulasi-D-3-benign.txt` |
| Bukti serangan | `10-simulasi-D-1-serangan.txt` | `10-simulasi-D-2-serangan.txt` | `10-simulasi-D-3-serangan.txt` |

"Evaluasi" adalah `lastEvaluation` rule; "teramati" adalah waktu skrip pemantau pertama kali melihat status itu, sehingga bukan waktu transisi persis. Nilai hitungan saat alert tidak tercatat: `value=1e+00` di bukti bukan jumlah request atau port.

## Klasifikasi

| Alert | Label sumber | Klasifikasi | Dasar |
|---|---|---|---|
| D-1 Firing | `ip=192.168.56.1` | True positive | lalu lintas serangan dibangkitkan Arif dari laptop |
| D-2 Firing | `ip=192.168.56.1` | True positive | sama |
| D-3 Firing | `src=192.168.56.1` | True positive | sama |

True positive di sini berarti rule mendeteksi simulasi yang dimaksud, bukan serangan pihak lain.

**False positive: tidak ada yang teramati** pada bukti simulasi. Ini bukan bukti bahwa rule bebas false positive: hanya ada tiga run benign (D-1, D-2, D-3), semuanya di bawah ambang (D-1 dan D-2: masing-masing 3 request yang dihitung rule; D-3: 2 DPT, ambang minimal 4, satu kali jalan), dan tanpa lalu lintas pengguna nyata. Run itu bukan uji batas ambang dan bukan baseline. Daftar kemungkinan false positive di tiap berkas rule belum diuji.

Catatan pengamatan:

- Pada keadaan awal run D-2 benign (07:47:00), D-1 masih `firing` (`activeAt` 07:43:30), dan `inactive` pada keadaan dasar pantauan (evaluasi 07:47:30). Ini tidak diklasifikasikan false positive. Penafsiran: sisa serangan D-1 (07:41:55) yang masih dalam jendela 5 menit pada evaluasi 07:46:30. Jarak ke run itu sekitar 5 menit, kurang dari 6 menit yang diminta catatan skrip. D-2 sendiri `inactive`.
- Sebelum run D-3 serangan, instance D-3 untuk `src=192.168.56.1` sudah ada dengan status `Normal (NoData)` (`activeAt` 08:08:30). Lalu lintas asalnya tidak tercatat di berkas bukti. Rule D-3 `inactive` sebelum lalu lintas dikirim.
- Status di luar jendela pantauan tiap run tidak terekam di bukti.
- Pada keadaan awal run D-3 benign (2026-11-26 04:27:35) terlihat instance D-3 untuk `src=34.120.177.193`, `Normal (NoData)` (`activeAt` 2026-11-25T13:04:30Z). Itu bukan alamat admin. **Temuan ini belum diselidiki**, termasuk sumbernya. Instance itu tidak tampak lagi mulai 04:31:48.

## Penyetelan (tuning)

### D-3: ambang > 3 (minimal 4 DPT berbeda)

- Rancangan awal memakai ambang 20 dari contoh materi kuliah. Bukti tidak menunjukkan rule dengan ambang itu pernah dipasang.
- Pengukuran (satu kali): pindai 30 port menghasilkan 10 baris `[UFW BLOCK]` dengan 5 DPT berbeda (`bukti/08-deteksi-uji.txt`, bagian A dan B2). Pada kondisi itu ambang 20 tidak tercapai.
- Aturan LOG UFW dibatasi `--limit 3/min --limit-burst 10` (bagian B1). Pembatas ini penjelasan yang cocok dengan angka di atas, tetapi **belum diuji terpisah** (`detection/D-3-pemindaian-port.yml`).
- Hasil: run serangan 30 port mencapai Firing. Ambang ini belum divalidasi dengan pengukuran kedua maupun lalu lintas normal.
- Query B5 pada bukti 08 menghasilkan 7 DPT dengan jendela 15 menit; jendela itu juga memuat lalu lintas uji sebelumnya, sehingga tidak dipakai sebagai hasil pindaian tunggal.

### D-2: 307 dikecualikan

- Alasan pengecualian: **alasan tidak tercatat**.
- Yang tercatat: GET `/admin` tanpa cookie dijawab 307 (`bukti/08-deteksi-uji.txt` bagian A); run benign dengan 20 kali 307 tidak memicu D-2. Run itu tidak membandingkan rule yang menghitung 307.
- Konsekuensi tercatat: percobaan anonim ke halaman `/admin` yang dialihkan ke `/masuk` tidak terhitung (`detection/D-2-rute-sensitif.yml`).

Tidak ada penyetelan lain sesudah simulasi yang tercatat di bukti.

## Keterbatasan

- Ambang D-1 dan D-2 (> 10) ditetapkan dari pertimbangan, belum diukur dari baseline lalu lintas normal.
- Uji di batas ambang (tepat di bawah dan tepat di atas) tidak dilakukan.
- Ambang D-3 hanya dari satu pengukuran.
- Bucket pembatas log UFW dipakai bersama semua sumber (dampaknya belum diuji).
- Pemindaian lambat (3 DPT tercatat atau kurang dalam 5 menit) tidak memicu D-3.
- Port yang dipublikasikan Docker (DOCKER-USER) tidak dicatat sebagai `[UFW BLOCK]` (belum diuji dengan lalu lintas).
- D-3 benign hanya dijalankan satu kali, di bawah ambang (2 DPT, ambang minimal 4), dan tidak Firing. Itu bukan lalu lintas sah sesungguhnya, bukan uji batas ambang, dan bukan baseline.
- D-1 tidak mencakup endpoint kirim OTP.
- D-2 ikut menghitung 404 untuk data yang memang tidak ada. Status 403 dan 404 tidak diuji pada simulasi.
- Hasil render annotation `{{ .Labels.ip }}` dan `{{ .Labels.src }}` belum diverifikasi.
- Tidak ada kanal notifikasi eksternal (keputusan pemilik produk). Bukti alert adalah status Firing.

## Pembaruan v1.0: uji ulang di staging (25 Desember 2026)

Rule tidak diubah. Perintah: `deploy/uji/10-deteksi-simulasi.ps1 -Skenario D-n -Mode serangan -Rilis v1.0`.

| Rule | Lalu lintas mulai | Firing teramati | Selang | Lalu lintas | Bukti |
|---|---|---|---|---|---|
| D-1 | 14:50:22Z | 14:51:33Z | 71 detik | 30 POST: 400=3, 429=27 | `bukti/10-simulasi-D-1-serangan-v1.0.txt` |
| D-2 | 14:53:20Z | 14:54:42Z | 82 detik | 15 POST: 401=15 | `bukti/10-simulasi-D-2-serangan-v1.0.txt` |
| D-3 | 14:55:44Z | 14:57:44Z | 120 detik | 30 port, semua filtered | `bukti/10-simulasi-D-3-serangan-v1.0.txt` |

Ketiganya true positive (simulasi yang dibangkitkan Arif). Jarak antar skenario hanya sekitar 3 menit, bukan 6 menit seperti catatan skrip, sehingga D-1 masih Firing saat D-2 dimulai dan D-2 masih Firing saat D-3 dimulai. Rule sasaran tiap run berstatus `inactive` sebelum lalu lintasnya dikirim, jadi hasilnya tetap dapat dibaca. Run benign tidak diulang pada v1.0.

**Sumber `34.120.177.193` pada run D-3 benign (26 November).** Sebelumnya tertulis belum diselidiki. Dugaannya paket balasan dari grafana.com yang datang terlambat, jadi kemungkinan false positive:

- Sebuah [utas di forum komunitas Grafana](https://community.grafana.com/t/understanding-grafana-outgoing-connection-firewall-configuration/101332) menyebut alamat itu milik grafana.com.
- `monitoring/compose.monitoring.yaml` mematikan laporan statistik dan pemeriksaan versi Grafana, tetapi tidak pemeriksaan versi plugin, yang juga menghubungi grafana.com.

Ini tetap dugaan. Log aslinya sudah melewati masa simpan 30 hari, jadi tidak bisa dipastikan lagi.

### Penanganan menurut PB-01 (25 Desember 2026)

D-1 dipicu sekali lagi, lalu ditangani menurut `playbooks/PB-01-tebakan-otp-dan-rute-sensitif.md`. Arif memegang semua peran. Lalu lintasnya uji sendiri. Bukti: `bukti/10-simulasi-D-1-serangan-v1.0-pb01.txt`, `bukti/v1.0/43-pb01-penanganan.txt`, `bukti/v1.0/43-pb01-blokir-laptop.txt`. Hash `34637e1` di kepala berkas pertama adalah commit repositori di laptop saat skrip dijalankan; yang diuji adalah kandidat rilis `45eec74`.

| Waktu (UTC) | Kejadian |
|---|---|
| 17:21:26 | Lalu lintas mulai: 30 POST sign-in OTP (400=3, 429=27), selesai 17:21:27 |
| 17:21:33 | D-1 `pending` teramati |
| 17:22:33 | D-1 `firing` teramati (selang 67 detik dari awal lalu lintas) |
| 17:23:01 | Triase: log akses Nginx, tabel `sessions` dan `audit_logs` |
| 17:24:33 | Keputusan dicatat. DP-1: true positive, uji sendiri. DP-2: negatif. DP-3: penahanan tidak wajib; P-2 dijalankan sebagai latihan. Severity S3 |
| 17:24:50 | Laptop teramati terblokir di port 443 |
| 17:26:34 | Laptop teramati pulih |
| 17:27:17 | Penutupan: sisa aturan blok 0, D-1 sampai D-3 `inactive`, tidak ada permintaan sign-in OTP sesudah serangan, tiga container jalan |

Pelajaran dan celah:

- Berjalan: rule menyala, kueri triase menjawab DP-2, dan P-2 memblokir lalu hilang sendiri.
- Firing diketahui karena skrip uji memantau Grafana. Tanpa notifikasi ke luar, operator tidak akan tahu pada kejadian nyata (kebijakan, tindakan nomor 5).
- Triase memakai log akses Nginx di VM, bukan tampilan Grafana seperti PB-01 fase 2 langkah 1.
- Satu sesi Admin yang sah dibuat tiga menit sebelum serangan. DP-2 tetap bergantung pada operator mengenali loginnya sendiri.
- Tidak dilatih: P-3, P-4, pemberantasan, dan pemulihan. Apakah SSH tetap bisa dipakai selama P-2 juga tidak diperiksa.

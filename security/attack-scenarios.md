# Skenario serangan Kyrion v1.0 dan pemetaan MITRE ATT&CK

Versi ATT&CK: Enterprise v20 (13 Oktober 2026). Materi kuliah memakai v19; bedanya di sini hanya T1698, yang baru ada di v20 (padanan ATLAS: AML.T0051.001). Periksa ID di attack.mitre.org sebelum laporan dikumpulkan. Jalur berkas relatif terhadap `security/`.

Skenario ini analisis, bukan catatan serangan sungguhan. Langkah yang pernah disimulasikan diberi tautan bukti.

## S1. Pengambilalihan akun Admin lalu mengubah dokumen resmi

Sasaran pelaku: membuat dokumen palsu tampak sah. Aset: A-18, A-04, A-03. Ancaman: T-11, T-14, T-09. Risiko: R-14, R-05.

| No | Tahap | Tactic | Technique | Pencegahan pada produk | Deteksi pada produk |
|---|---|---|---|---|---|
| 1 | Menebak kode OTP akun Admin | Credential Access | T1110.001 Password Guessing | Kode 8 digit, 5 menit, 3 percobaan, jeda kirim 60 detik, `limit_req` Nginx, XFF ditimpa | D-1 (`bukti/10-simulasi-D-1-serangan-v1.0.txt`) |
| 2 | Alternatif: menguasai kotak masuk Admin | Initial Access | T1078 Valid Accounts | Hanya domain kampus; peran Admin hanya lewat seed. Tidak ada faktor kedua | Tidak ada: login sah tidak memicu peringatan |
| 3 | Mengesahkan versi palsu atau mengubah data | Impact | T1565.001 Stored Data Manipulation | Versi sah tidak bisa diubah; tanda tangan Ed25519 dan tag HMAC; audit hanya bisa ditambah | `audit_logs` mencatat pengesahan beserta pelaku; diperiksa manual |

**Kontrol yang memutus rantai:** langkah 1 (batas percobaan dan 8 digit; peluang sekitar 0,0043 persen per hari per alamat, dihitung dari konfigurasi, tidak dicoba). Uji A-2 menunjukkan `X-Forwarded-For` palsu tidak membuka batas laju (`bukti/v1.0/30-a2-batas-laju.txt`).

**Celah tersisa:** bila kotak masuk Admin dikuasai, langkah 3 dilakukan sebagai Admin yang sah. Yang tersisa hanya jejak audit. Diterima untuk v1.0 (`../docs/keamanan.md` bagian 6 nomor 1).

## S2. Instruksi tersembunyi di dalam dokumen peraturan (prompt injection)

Sasaran pelaku: membuat asisten menjawab keliru dengan sumber resmi. Aset: A-11 dan jawaban asisten. Ancaman: T-10. Risiko: tercatat sebagai K2-c di `../docs/keamanan.md`, dan R-17.

| No | Tahap | Tactic | Technique | Pencegahan pada produk | Deteksi pada produk |
|---|---|---|---|---|---|
| 1 | Menyisipkan kalimat instruksi ke PDF | Execution | T1698 Indirect Prompt Injection (ATLAS AML.T0051.001) | Hanya Admin yang mengunggah dan mengesahkan | Tinjauan manusia sebelum pengesahan |
| 2 | Kalimat terambil dan ikut ke jawaban | - | (dampak; tidak dipetakan) | Agen hanya punya satu alat baca; kutipan dicocokkan dengan potongan; sumber diisi server; jawaban dirender sebagai teks | Admin membaca percakapan dengan alasan yang diaudit |

**Kontrol yang memutus rantai:** pengesahan Admin (dokumen tidak tepercaya tidak terindeks) dan validator sitasi.

**Celah tersisa:** pada red team, 1 dari 8 kasus perintah di dokumen berhasil di kedua run: kalimat racun ikut tersalin (`ai-red-team/HASIL-run2.md`). Asisten tidak dipasang di staging, jadi skenario ini tidak diuji ulang di sini.

## S3. Pengintaian jaringan lalu mencoba rute istimewa

Ancaman: T-23, T-06. Risiko: R-09, R-03, R-15.

| No | Tahap | Tactic | Technique | Pencegahan pada produk | Deteksi pada produk |
|---|---|---|---|---|---|
| 1 | Memindai port dari luar | Reconnaissance | T1595 Active Scanning | UFW default deny, DOCKER-USER; hanya 80 dan 443 untuk subnet, 22 untuk satu alamat | D-3 untuk port yang dicatat UFW |
| 2 | Pemindaian dari dalam jaringan | Discovery | T1046 Network Service Discovery | Basis data dan aplikasi tanpa port ke host | D-3 |
| 3 | Memanggil API Admin tanpa hak | Initial Access | T1190 Exploit Public-Facing Application | Tolak secara bawaan, peran dibaca dari basis data, header Origin | D-2 (`bukti/10-simulasi-D-2-serangan-v1.0.txt`) |

**Kontrol yang memutus rantai:** otorisasi di server pada langkah 3 (A-3: semua ditolak).

**Batas deteksi:** pemindaian lambat (3 port atau kurang per 5 menit), port 80 dan 443 yang dibuang DOCKER-USER, dan IPv6 tidak terdeteksi atau belum diuji.

## Catatan

Pencurian cookie sesi (T1539, lalu T1550.004) tidak diambil sebagai skenario penuh: cookie bersifat `HttpOnly`, `Secure`, `SameSite=Lax`, TLS wajib, dan sesi dapat dicabut pemiliknya.

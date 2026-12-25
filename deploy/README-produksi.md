# Produksi https://kyrion.app

| | |
| --- | --- |
| Platform | VM ARM Oracle Cloud Always Free (2 OCPU, 12 GB RAM), Docker Compose, dan PostgreSQL di server yang sama |
| Konfigurasi | `/srv/kyrion/env/kyrion.env` dan berkas rahasia di `/srv/kyrion/secrets`; variabelnya di [docs/keamanan.md](../docs/keamanan.md) bagian 5 |
| Bukti CI | [Riwayat CI di `main`](https://github.com/arifmuftitharsa/kyrion/actions/workflows/ci.yml?query=branch%3Amain) |

Nginx produksi memakai `compose.vm.yaml` ditambah override `compose.prod.yaml` (konfigurasi `deploy/nginx/kyrion.app.conf`). Sertifikat Let's Encrypt diterbitkan certbot di host dengan metode webroot.

Semua perintah dijalankan di server, dari root repository.

## Prasyarat

- DNS A (dan AAAA, bila dipakai) `kyrion.app` menunjuk ke server. Server hanya mendengarkan IPv4, jadi jangan buat AAAA tanpa memastikan IPv6 dilayani.
- Docker, certbot, dan openssl sudah terpasang di host.
- Stack aplikasi siap (rahasia, image, basis data) seperti di staging, dengan `BETTER_AUTH_URL=https://kyrion.app` di `/srv/kyrion/env/kyrion.env`.
- Port 80 dan 443 terbuka ke publik. `deploy/ufw/docker-user.rules` hanya untuk VM staging; jangan dipasang di server produksi (tantangan ACME gagal). Aturan produksi ada di bagian [Egress kontainer](#egress-kontainer).

## Bootstrap pertama kali

1. Siapkan direktori.

   ```bash
   sudo install -d -m 0755 /srv/kyrion/acme /srv/kyrion/tls
   ```

2. Buat sertifikat sementara. Nginx butuh sertifikat untuk bisa start, dan kedua berkas harus ada sebelum `up` (kalau tidak, Docker membuat direktori). Lewati bila berkas sudah ada. UID 101 adalah pengguna nginx-unprivileged.

   ```bash
   sudo openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 7 \
     -subj /CN=kyrion.app -addext subjectAltName=DNS:kyrion.app \
     -keyout /srv/kyrion/tls/server.key -out /srv/kyrion/tls/server.crt
   sudo chown 101:101 /srv/kyrion/tls/server.key /srv/kyrion/tls/server.crt
   sudo chmod 0400 /srv/kyrion/tls/server.key
   sudo chmod 0444 /srv/kyrion/tls/server.crt
   ```

3. Start. Selalu pakai kedua `-f`: tanpa `compose.prod.yaml`, Nginx kembali ke konfigurasi staging `kyrion.test`.

   ```bash
   sudo docker compose --env-file /srv/kyrion/env/kyrion.env -f compose.vm.yaml -f compose.prod.yaml up -d
   ```

4. Terbitkan sertifikat ECDSA.

   ```bash
   sudo certbot certonly --webroot -w /srv/kyrion/acme -d kyrion.app \
     --key-type ecdsa --elliptic-curve secp256r1
   ```

5. Pasang deploy hook, lalu jalankan sekali secara manual untuk memasang sertifikat yang baru terbit.

   ```bash
   sudo install -m 0755 deploy/certbot/kyrion-deploy-hook.sh /etc/letsencrypt/renewal-hooks/deploy/
   sudo RENEWED_LINEAGE=/etc/letsencrypt/live/kyrion.app /etc/letsencrypt/renewal-hooks/deploy/kyrion-deploy-hook.sh
   ```

6. Uji perpanjangan. Dry run tidak menjalankan deploy hook; hook sudah diuji di langkah 5. Pastikan juga timer certbot aktif (`systemctl list-timers | grep certbot`).

   ```bash
   sudo certbot renew --dry-run
   ```

7. Periksa hasil.

   ```bash
   curl -sI http://kyrion.app/                  # 301 ke https://kyrion.app/
   curl -sI https://kyrion.app/masuk            # 200, ada Strict-Transport-Security
   curl -skI --resolve lain.test:443:127.0.0.1 https://lain.test/   # gagal di handshake TLS
   ```

## Memasang versi baru

Satu perintah, dari tag atau commit yang CI-nya sudah lulus:

```bash
bash deploy/pasang.sh v1.0
```

| Langkah | Yang dilakukan | Bila gagal |
| --- | --- | --- |
| 1. CI | Memastikan job `web`, `integrasi`, dan `ai` pada commit itu lulus | Berhenti |
| 2. Cadangan | Menjalankan [cadangan](#cadangan) terenkripsi | Berhenti |
| 3. Image | Membangun `kyrion-web`, `kyrion-web:tools`, dan `kyrion-ai` dari commit itu | Berhenti |
| 4. Migrasi | `prisma migrate deploy` lewat service `tools` | Berhenti |
| 5. Layanan | Mengganti `app`, `ai`, dan `indexer`, lalu memulai ulang Nginx | Image sebelumnya dipasang lagi |
| 6. Uji asap | `app` dan `ai` sehat, `indexer` berjalan tanpa pernah mati, `/masuk` 200, `/` 307, dan API tanpa login 401 | Image sebelumnya dipasang lagi |

Sampai langkah 4, layanan yang berjalan tidak disentuh. Migrasi tidak ikut mundur bersama image, jadi migrasi harus tetap cocok dengan versi sebelumnya: kolom baru ditambah dulu, kolom lama dihapus di rilis berikutnya.

`indexer` memeriksa antrean setiap 10 detik, jadi versi yang baru disahkan terindeks tanpa perintah. Hasilnya terlihat di daftar versi dan di `kc logs indexer`.

Skrip ini hanya memulai ulang Nginx. Kalau susunan `nginx` di berkas compose berubah, buat ulang containernya sekali sesudah pemasangan:

```bash
sudo docker compose --env-file /srv/kyrion/env/kyrion.env -f compose.vm.yaml -f compose.prod.yaml up -d nginx
```

Kembali ke versi sebelumnya memakai perintah yang sama dengan tag lamanya. Alurnya diuji di CI dengan tiruan: `deploy/uji/11-pasang-tiruan.sh`.

Pemasangan sengaja dimulai dari server, bukan otomatis dari GitHub Actions. Supaya otomatis, GitHub harus memegang akses root ke server yang menyimpan kunci tanda tangan dan isi percakapan.

## Egress kontainer

`deploy/iptables/kyrion-docker-user.rules` mengisi rantai `DOCKER-USER`, dimuat oleh `deploy/iptables/kyrion-egress.service`:

- Semua kontainer: `169.254.0.0/16` (metadata cloud) ditolak, kecuali DNS ke `169.254.169.254`.
- `ai` dan `indexer` (jaringan `kyr-keluar`): selain DNS itu, hanya TCP 443 ke alamat publik.
- Port publik 80 dan 443 tidak dibatasi.

`/etc/iptables/rules.v4` bawaan Oracle tidak diubah.

### 1. Siapkan perintah dan skrip uji

Di satu sesi shell (diulang setelah login ulang atau reboot):

```bash
kc() { sudo docker compose --env-file /srv/kyrion/env/kyrion.env -f compose.vm.yaml -f compose.prod.yaml "$@"; }

cat > /tmp/uji-ai.py <<'EOF'
import socket

print("DNS", socket.getaddrinfo("example.com", 80, socket.AF_INET)[0][4][0])
for host, port in [("169.254.169.254", 80), ("10.0.0.1", 443), ("example.com", 80),
                   ("generativelanguage.googleapis.com", 443)]:
    try:
        socket.create_connection((host, port), timeout=5).close()
        print("BERHASIL", host, port)
    except OSError as e:
        print("GAGAL", host, port, e)
EOF

cat > /tmp/uji-app.js <<'EOF'
const net = require("node:net");
const dns = require("node:dns/promises");

function uji(host, port) {
  return new Promise((selesai) => {
    const soket = net.connect({ host, port, family: 4 });
    const akhiri = (hasil) => {
      soket.destroy();
      console.log(hasil, host, port);
      selesai();
    };
    soket.setTimeout(5000, () => akhiri("GAGAL (timeout)"));
    soket.once("connect", () => akhiri("BERHASIL"));
    soket.once("error", (e) => akhiri(`GAGAL (${e.code})`));
  });
}

(async () => {
  console.log("DNS", (await dns.lookup("send.api.mailtrap.io", { family: 4 })).address);
  await uji("169.254.169.254", 80);
  await uji("send.api.mailtrap.io", 443);
})();
EOF
```

### 2. Uji pembanding sebelum dipasang

Tanpa ini, "GAGAL" sesudah pemasangan tidak membuktikan apa pun.

```bash
kc exec -T ai python - < /tmp/uji-ai.py
kc exec -T app node - < /tmp/uji-app.js
kc exec -T ai cat /etc/resolv.conf
kc exec -T app cat /etc/resolv.conf
```

`ExtServers` di kedua `resolv.conf` harus `[host(127.0.0.53)]` atau `[169.254.169.254]`; keduanya aman. Di server produksi nilainya `host(127.0.0.53)` pada `ai` dan `app` (keterangan Arif, 22-23 Desember 2026): DNS diteruskan dari host sehingga tidak lewat `DOCKER-USER`. Kalau nilainya lain, **berhenti**: DNS bisa tertolak sesudah aturan dipasang. Hasil koneksi yang diharapkan:

| Dari | Tujuan | Sebelum | Sesudah |
| --- | --- | --- | --- |
| `ai` | DNS `example.com` | alamat tercetak | alamat tercetak |
| `ai` | `169.254.169.254:80` | BERHASIL | GAGAL |
| `ai` | `10.0.0.1:443` (privat) | apa pun | GAGAL |
| `ai` | `example.com:80` | BERHASIL | GAGAL |
| `ai` | `generativelanguage.googleapis.com:443` | BERHASIL | BERHASIL |
| `app` | DNS `send.api.mailtrap.io` | alamat tercetak | alamat tercetak |
| `app` | `169.254.169.254:80` | BERHASIL | GAGAL |
| `app` | `send.api.mailtrap.io:443` | BERHASIL | BERHASIL |

### 3. Pasang

```bash
sudo iptables-restore --noflush --test deploy/iptables/kyrion-docker-user.rules && echo OK   # OK
sudo install -D -m 0644 deploy/iptables/kyrion-docker-user.rules /etc/kyrion/kyrion-docker-user.rules
sudo install -m 0644 deploy/iptables/kyrion-egress.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now kyrion-egress
systemctl is-active kyrion-egress                                                           # active
```

Setelah berkas aturan berubah: ulangi `install`, lalu `sudo systemctl restart kyrion-egress`.

### 4. Uji sesudah dipasang

1. Jalankan lagi perintah uji di langkah 2; bandingkan dengan kolom "Sesudah".
2. Periksa penghitung paket. Kolom `pkts` harus lebih dari 0 pada `DROP 169.254.0.0/16`, `DROP 10.0.0.0/8`, `RETURN` port 443, dan `DROP` terakhir `kyr-keluar`. Ini bukti kegagalan berasal dari aturan. `RETURN` port 53 boleh 0: dengan `ExtServers` `host(127.0.0.53)`, DNS `ai` tidak menaikkan penghitungnya (27 tetap 27), sedangkan DNS dari kontainer di jaringan bawaan Docker menaikkannya (27 ke 28) (keterangan Arif, 22-23 Desember 2026). Aturan port 53 tetap diperlukan untuk kontainer di jaringan bawaan, misalnya saat `docker build`.

   ```bash
   sudo iptables -nvL DOCKER-USER
   ```

3. Muat ulang tidak menggandakan aturan.

   ```bash
   sudo systemctl restart kyrion-egress
   sudo iptables -S DOCKER-USER | grep -c '^-A'    # 14
   ```

4. Situs publik tetap terjangkau. Jalankan dari luar server:

   ```bash
   curl -sI https://kyrion.app/masuk               # 200
   ```

5. Restart Docker (layanan terhenti sebentar). Waktu aktif unit harus baru.

   ```bash
   systemctl show kyrion-egress -p ActiveEnterTimestamp
   sudo systemctl restart docker
   systemctl show kyrion-egress -p ActiveEnterTimestamp   # lebih baru
   sudo iptables -S DOCKER-USER | grep -c '^-A'           # 14
   ```

6. Reboot, login lagi, lalu:

   ```bash
   systemctl is-active kyrion-egress                      # active
   sudo iptables -S DOCKER-USER | grep -c '^-A'           # 14
   ```

### Membatalkan

```bash
sudo systemctl disable --now kyrion-egress
sudo rm /etc/systemd/system/kyrion-egress.service /etc/kyrion/kyrion-docker-user.rules
sudo systemctl daemon-reload
sudo iptables -F DOCKER-USER     # kembali kosong seperti semula
```

### Keterbatasan

- Akses dari kontainer ke host sendiri lewat rantai `INPUT`, termasuk SSH port 22, **tidak** dibatasi aturan ini.
- Setelah reboot ada jeda singkat: kontainer bisa hidup sebelum aturan dimuat.
- `app` dan `nginx` hanya dibatasi dari metadata (`169.254.0.0/16`, kecuali DNS); selain itu egress-nya bebas. Aturan hanya untuk IPv4.
- Jangan jalankan `netfilter-persistent save`: aturan Docker ikut tertulis ke `rules.v4`. Setelah `netfilter-persistent reload` atau `restart`, jalankan `sudo systemctl restart docker` untuk memulihkan aturan Docker dan rantai ini.
- DNS ke resolver tetap bisa dipakai sebagai kanal keluar, dan `ai`/`indexer` boleh TCP 443 ke alamat publik mana pun.

## Cadangan

`deploy/backup/` membuat satu berkas terenkripsi [age](https://github.com/FiloSottile/age) setiap hari pukul 02.00 UTC. Isinya dump basis data, PDF, kunci tanda tangan dan keyring, serta kunci induk HMAC. Cadangan di server disimpan 14 hari; yang terbaru tidak pernah dihapus.

Yang tidak ikut: `/srv/kyrion/env`, rahasia lain di `/srv/kyrion/secrets`, dan sertifikat TLS. Semuanya dibuat ulang bila server hilang. Rancangan, batas, dan langkah pemulihan penuh ada di [security/backup-restore.md](../security/backup-restore.md).

### 1. Pasang

Grup `arif` adalah grup yang boleh membaca berkas cadangan. Keanggotaan baru berlaku mulai login berikutnya.

```bash
sudo apt-get install -y age
sudo groupadd -f arif && sudo usermod -aG arif ubuntu
kerja=$(mktemp -d) && cp deploy/backup/* deploy/uji/03-backup-vm.sh "$kerja"/
sudo bash "$kerja"/03-backup-vm.sh pasang    # "kode keluar unit: 0", satu berkas .tar.age, checksum OK
```

### 2. Salin ke luar server

Dari laptop, ke folder di luar repository. Ulangi sesudah ada versi baru yang disahkan: selama salinannya hanya di server, cadangan ikut hilang bersama server.

```powershell
scp -i <kunci-ssh> "ubuntu@kyrion.app:/srv/kyrion/backup/kyrion-backup-*" <folder-cadangan>
```

### 3. Uji pemulihan

Skrip memulihkan dump ke container sementara tanpa jaringan, lalu membandingkan jumlah baris dan checksum PDF. Basis data yang berjalan tidak disentuh. Kunci privat age tidak disimpan di server: kirim dari laptop ke `/dev/shm` (memori), lalu hapus begitu uji selesai.

```bash
sudo bash /srv/kyrion/backup/bin/restore-test.sh /dev/shm/kunci-age    # "gagal 0"
shred -u /dev/shm/kunci-age
```

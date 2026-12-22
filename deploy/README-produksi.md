# Produksi https://kyrion.app

Nginx produksi memakai `compose.vm.yaml` ditambah override `compose.prod.yaml` (konfigurasi `deploy/nginx/kyrion.app.conf`). Sertifikat Let's Encrypt diterbitkan certbot di host dengan metode webroot.

Semua perintah dijalankan di server, dari root repository.

## Prasyarat

- DNS A (dan AAAA, bila dipakai) `kyrion.app` menunjuk ke server. Server hanya mendengarkan IPv4, jadi jangan buat AAAA tanpa memastikan IPv6 dilayani.
- Docker, certbot, dan openssl sudah terpasang di host.
- Stack aplikasi siap (rahasia, image, basis data) seperti di staging, dengan `BETTER_AUTH_URL=https://kyrion.app` di `/srv/kyrion/env/kyrion.env`.
- Port 80 dan 443 terbuka ke publik. `deploy/ufw/docker-user.rules` ditulis untuk VM staging (hanya `192.168.56.0/24`, antarmuka `enp0s8`/`enp0s3`): sesuaikan di server produksi, kalau tidak tantangan ACME gagal.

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

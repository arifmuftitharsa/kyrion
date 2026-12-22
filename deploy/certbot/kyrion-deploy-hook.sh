#!/usr/bin/env bash
# Deploy hook certbot: salin sertifikat kyrion.app ke berkas yang di-mount Nginx, lalu reload.
# Pasang di /etc/letsencrypt/renewal-hooks/deploy/ (lihat deploy/README-produksi.md).
set -euo pipefail

TLS_DIR="${TLS_DIR:-/srv/kyrion/tls}"
lineage="${RENEWED_LINEAGE:?RENEWED_LINEAGE wajib diisi (diberikan certbot)}"

# Hook di direktori ini berjalan untuk semua lineage.
[[ "$(basename "$lineage")" == "kyrion.app" ]] || exit 0

cert="$lineage/fullchain.pem"
key="$lineage/privkey.pem"

# Validasi sebelum menulis: cipher Nginx hanya ECDHE-ECDSA, dan pasangan yang salah membuat restart gagal.
cert_pub="$(openssl x509 -in "$cert" -noout -pubkey)"
key_pub="$(openssl pkey -in "$key" -pubout)"
[[ "$cert_pub" == "$key_pub" ]] || { echo "Sertifikat tidak cocok dengan kunci privat" >&2; exit 1; }
[[ "$(openssl x509 -in "$cert" -noout -text)" == *id-ecPublicKey* ]] || { echo "Kunci bukan ECDSA" >&2; exit 1; }

for target in "$TLS_DIR/server.crt" "$TLS_DIR/server.key"; do
    [[ -f "$target" ]] || { echo "Berkas tujuan tidak ada: $target" >&2; exit 1; }
done

# Isi di tempat (bukan mv/cp baru): bind mount per berkas mengikuti inode; pemilik dan izin tetap.
cat "$cert" > "$TLS_DIR/server.crt"
cat "$key" > "$TLS_DIR/server.key"

nginx_id="$(docker ps -q \
    --filter label=com.docker.compose.project=kyrion-vm \
    --filter label=com.docker.compose.service=nginx)"
[[ -n "$nginx_id" ]] || { echo "Kontainer nginx tidak berjalan; sertifikat tersalin, reload dilewati" >&2; exit 1; }

docker exec "$nginx_id" nginx -t
docker exec "$nginx_id" nginx -s reload

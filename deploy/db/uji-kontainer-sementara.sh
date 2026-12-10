#!/usr/bin/env bash
# Uji peran DB di kontainer SEMENTARA (data kosong), tanpa menyentuh DB dev maupun .env.
# Urutan: roles.sql -> prisma migrate deploy sebagai kyrion_ddl -> roles.sql lagi -> uji negatif/positif.
# Sekaligus menjawab [CEK] rencana 4a: CREATE EXTENSION IF NOT EXISTS vector oleh kyrion_ddl saat ekstensi sudah ada.
# Pemakaian (Git Bash, dari akar repo):  bash deploy/db/uji-kontainer-sementara.sh
# Kata sandi keempat peran dibuat acak DI DALAM kontainer (/tmp/sandi, mode 0600) dan hilang bersama kontainer.
# Kata sandi superuser bootstrap sementara dibuat acak di shell ini (tidak dicetak, tidak dari .env).
# Hasil ditulis ke deploy/db/keluaran-kontainer-sementara.txt (skrip menolak berjalan bila berkas itu sudah ada).

set -euo pipefail
export MSYS_NO_PATHCONV=1  # Git Bash: jangan ubah "/tmp/..." menjadi jalur Windows

# Sama dengan image di compose.yaml (pgvector 0.8.7, PostgreSQL 18.7).
IMAGE="${IMAGE:-pgvector/pgvector@sha256:ab49524d18df7200b74ac9a475e1db6297fc1eb57da4c214c63d10ecc4b754fa}"
NAMA="kyrion-uji-peran-$$"
PORT="${PORT_UJI:-55432}"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$DIR/../.." && pwd)"
KELUARAN="${KELUARAN:-$DIR/keluaran-kontainer-sementara.txt}"
[ -e "$KELUARAN" ] && { echo "FATAL: $KELUARAN sudah ada; pindahkan atau hapus dulu"; exit 1; }

# Salinan LF dari skrip uji dan roles.sql: di Windows (autocrlf) berkas kerja ber-CRLF dan bash/psql menolaknya.
LF_DIR="$(mktemp -d)"
for f in uji-negatif-peran.sh roles.sql; do tr -d '\r' < "$DIR/$f" > "$LF_DIR/$f"; done

trap 'docker stop "$NAMA" >/dev/null 2>&1 || true; rm -rf "$LF_DIR"' EXIT

SUPER_PW="$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')"
docker run -d --rm --name "$NAMA" -p "127.0.0.1:$PORT:5432" \
  -e POSTGRES_USER=uji_super -e POSTGRES_PASSWORD="$SUPER_PW" -e POSTGRES_DB=kyrion_uji "$IMAGE" >/dev/null

echo "Menunggu inisialisasi kontainer $NAMA ..."
for _ in $(seq 1 90); do
  if docker logs "$NAMA" 2>&1 | grep -q 'PostgreSQL init process complete' \
     && docker exec "$NAMA" pg_isready -U uji_super -d kyrion_uji -q; then break; fi
  sleep 1
done
docker exec "$NAMA" pg_isready -U uji_super -d kyrion_uji -q || { echo "FATAL: DB sementara tidak siap"; exit 1; }
docker exec "$NAMA" postgres --version

docker exec "$NAMA" sh -c 'umask 077; mkdir -p /tmp/sandi; for r in ddl app agent indexer; do head -c 24 /dev/urandom | od -An -tx1 | tr -d " \n" > /tmp/sandi/$r; done'

export DOCKER_CMD=docker DB_CONTAINER="$NAMA" SANDI_DI_KONTAINER=/tmp/sandi
export DB_HOST="$(docker exec "$NAMA" hostname)"  # bukan 127.0.0.1: loopback di image ini "trust", sandi tidak teruji

echo "== 1. roles.sql (tabel belum ada: hak per tabel dilewati) =="
KELUARAN=/dev/null bash "$LF_DIR/uji-negatif-peran.sh" --hanya-terapkan-roles

echo "== 2. prisma migrate deploy sebagai kyrion_ddl =="
DDL_PW="$(docker exec "$NAMA" cat /tmp/sandi/ddl)"
(cd "$ROOT/apps/web" && DATABASE_URL="postgresql://kyrion_ddl:${DDL_PW}@127.0.0.1:${PORT}/kyrion_uji" npx prisma migrate deploy)

echo "== 3. roles.sql lagi, lalu uji =="
KELUARAN="$KELUARAN" bash "$LF_DIR/uji-negatif-peran.sh" --terapkan-roles

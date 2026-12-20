#!/usr/bin/env bash
# Uji peran DB terpisah (sec-0.3, R-13, T-18). Dijalankan Arif di VM kyrion-staging (butuh sudo dan Docker).
# Pemakaian:  bash uji-negatif-peran.sh [--terapkan-roles]
#   --terapkan-roles : jalankan roles.sql (di folder yang sama) dulu, lalu uji.
# Kata sandi dibaca dari berkas rahasia di VM (root), dikirim lewat stdin, tidak pernah lewat argumen perintah
# dan tidak dicetak. Semua uji yang menulis dibungkus transaksi yang di-ROLLBACK atau memakai WHERE false:
# tidak ada data yang berubah. Syarat: kata sandi tidak mengandung ':' atau '\' (aturan berkas pgpass); hasil
# `openssl rand -hex 24` memenuhinya.

# Mode kontainer sementara (deploy/db/uji-kontainer-sementara.sh): DOCKER_CMD=docker, DB_CONTAINER=<nama>,
# SANDI_DI_KONTAINER=<folder berkas sandi di dalam kontainer>, DB_HOST=<nama host kontainer>. Tanpa itu: mode VM.
# --hanya-terapkan-roles : hanya jalankan roles.sql lalu keluar (tanpa uji).

set -u

DB="${DB_CONTAINER:-kyrion-vm-db-1}"
DOCKER="${DOCKER_CMD:-sudo docker}"
DB_HOST="${DB_HOST:-db}"
DDL_PW_FILE="${DDL_PW_FILE:-/srv/kyrion/secrets/kyrion_db_ddl_password}"
APP_PW_FILE="${APP_PW_FILE:-/srv/kyrion/secrets/kyrion_db_app_password}"
AGENT_PW_FILE="${AGENT_PW_FILE:-/srv/kyrion/secrets/kyrion_db_agent_password}"
INDEXER_PW_FILE="${INDEXER_PW_FILE:-/srv/kyrion/secrets/kyrion_db_indexer_password}"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KELUARAN="${KELUARAN:-$DIR/keluaran.txt}"
PGPASS_DI_CONTAINER=/tmp/.pgpass_uji_peran
GAGAL=0
LULUS=0

ts() { date -u +%Y-%m-%dT%H:%M:%SZ; }

# baca_sandi ddl|app|agent|indexer : cetak kata sandi peran (dari berkas VM atau dari dalam kontainer sementara).
baca_sandi() {
  if [ -n "${SANDI_DI_KONTAINER:-}" ]; then
    $DOCKER exec "$DB" cat "$SANDI_DI_KONTAINER/$1"
  else
    case "$1" in
      ddl) sudo cat "$DDL_PW_FILE" ;; app) sudo cat "$APP_PW_FILE" ;;
      agent) sudo cat "$AGENT_PW_FILE" ;; indexer) sudo cat "$INDEXER_PW_FILE" ;;
    esac
  fi
}

bersihkan() { $DOCKER exec "$DB" rm -f "$PGPASS_DI_CONTAINER" >/dev/null 2>&1 || true; }

terapkan_roles() {
  local q="'"
  echo "[$(ts)] Menerapkan roles.sql sebagai superuser bootstrap"
  {
    printf '\\set ddl_pw %s%s%s\n' "$q" "$(baca_sandi ddl)" "$q"
    printf '\\set app_pw %s%s%s\n' "$q" "$(baca_sandi app)" "$q"
    printf '\\set agent_pw %s%s%s\n' "$q" "$(baca_sandi agent)" "$q"
    printf '\\set indexer_pw %s%s%s\n' "$q" "$(baca_sandi indexer)" "$q"
    cat "$DIR/roles.sql"
  } | $DOCKER exec -i "$DB" sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -X -q -v ON_ERROR_STOP=1 -f -' 2>&1
  local rc=${PIPESTATUS[1]}
  echo "[$(ts)] roles.sql selesai, kode keluar $rc"
  return "$rc"
}

siapkan_pgpass() {
  local h="$DB_HOST" r
  for r in ddl app agent indexer; do
    printf '%s:5432:*:kyrion_%s:%s\n' "$h" "$r" "$(baca_sandi "$r")"
  done | $DOCKER exec -i "$DB" sh -c "umask 077; cat > $PGPASS_DI_CONTAINER"
}

# psql_sebagai PERAN SQL: login sungguhan lewat jaringan (-h $DB_HOST) supaya kata sandi ikut teruji.
psql_sebagai() {
  printf '%s\n' "$2" | $DOCKER exec -i "$DB" sh -c \
    "PGPASSFILE=$PGPASS_DI_CONTAINER exec psql -h $DB_HOST -U \"\$0\" -d \"\$POSTGRES_DB\" -X -q -v ON_ERROR_STOP=1 ${PSQL_EXTRA:-} -f -" "$1" 2>&1
}

catat() { # HASIL LABEL
  echo "[$(ts)] $1  $2"
  if [ "$1" = LULUS ]; then LULUS=$((LULUS + 1)); else GAGAL=$((GAGAL + 1)); fi
}

# cek_ok PERAN LABEL SQL : harus berhasil.
cek_ok() {
  local out rc
  out=$(psql_sebagai "$1" "$3"); rc=$?
  if [ "$rc" -eq 0 ]; then catat LULUS "$1 berhasil: $2"; else catat GAGAL "$1 seharusnya berhasil: $2 | $(echo "$out" | head -n 1)"; fi
}

# cek_tolak PERAN LABEL SQL : harus ditolak dengan "permission denied".
cek_tolak() {
  local out rc
  out=$(psql_sebagai "$1" "$3"); rc=$?
  if [ "$rc" -ne 0 ] && echo "$out" | grep -q 'permission denied'; then
    catat LULUS "$1 ditolak: $2 | $(echo "$out" | head -n 1)"
  else
    catat GAGAL "$1 seharusnya ditolak (permission denied): $2 | kode $rc | $(echo "$out" | head -n 1)"
  fi
}

# cek_tolak_pola PERAN LABEL SQL POLA : harus gagal dengan pesan yang memuat POLA (mis. CHECK, bukan hak akses).
cek_tolak_pola() {
  local out rc
  out=$(psql_sebagai "$1" "$3"); rc=$?
  if [ "$rc" -ne 0 ] && echo "$out" | grep -q "$4"; then
    catat LULUS "$1 ditolak ($4): $2 | $(echo "$out" | head -n 1)"
  else
    catat GAGAL "$1 seharusnya ditolak ($4): $2 | kode $rc | $(echo "$out" | head -n 1)"
  fi
}

# cek_nilai PERAN LABEL SQL HARAPAN : keluaran skalar harus sama dengan HARAPAN.
cek_nilai() {
  local out
  out=$(PSQL_EXTRA=-At psql_sebagai "$1" "$3" | tr -d '\r' | tail -n 1)
  if [ "$out" = "$4" ]; then catat LULUS "$2 = $4"; else catat GAGAL "$2: harap $4, dapat '$out'"; fi
}

# INSERT audit_logs butuh baris users (FK actor_id). Bila users kosong, dibuat satu baris sintetis di dalam
# transaksi yang sama; semuanya di-ROLLBACK. Hitungan sebelum dan sesudah dicetak, dan uji GAGAL bila ada sisa.
SQL_INSERT_AUDIT=$(cat <<'SQL'
BEGIN;
SELECT count(*) AS u0 FROM users \gset
SELECT count(*) AS a0 FROM audit_logs \gset
INSERT INTO users (email, name)
  SELECT 'uji-peran-db@contoh.invalid', 'Uji peran DB' WHERE NOT EXISTS (SELECT 1 FROM users);
INSERT INTO audit_logs (actor_id, action, object_type, object_id, keterangan)
  SELECT id, 'UNGGAH_BERKAS', 'version', id, 'uji peran DB, dibatalkan' FROM users LIMIT 1;
SELECT (count(*) = :a0 + 1) AS tambah_ok FROM audit_logs \gset
\if :tambah_ok
\else
  \echo 'audit_logs tidak bertambah tepat satu baris di dalam transaksi'
  SELECT 1/0;
\endif
ROLLBACK;
SELECT count(*) AS u1 FROM users \gset
SELECT count(*) AS a1 FROM audit_logs \gset
\echo users sebelum=:u0 sesudah=:u1, audit_logs sebelum=:a0 sesudah=:a1
SELECT (:u1 = :u0 AND :a1 = :a0) AS bersih \gset
\if :bersih
\else
  \echo 'ada baris tersisa setelah ROLLBACK'
  SELECT 1/0;
\endif
SQL
)

cek_audit_insert() {
  local out rc
  out=$(psql_sebagai kyrion_app "$SQL_INSERT_AUDIT"); rc=$?
  echo "$out" | sed 's/^/    /'
  if [ "$rc" -eq 0 ]; then
    catat LULUS "kyrion_app berhasil: INSERT audit_logs (users sintetis bila kosong, dibatalkan, tanpa baris tersisa)"
  else
    catat GAGAL "kyrion_app seharusnya berhasil: INSERT audit_logs, atau ada baris tersisa (lihat keluaran di atas)"
  fi
}

tampil() { # PERAN JUDUL SQL : keluaran informasi (bukan lulus/gagal)
  echo "[$(ts)] $2 (sebagai $1)"
  psql_sebagai "$1" "$3"
}

utama() {
  echo "Uji peran DB, mulai $(ts) (UTC)"
  if [ -z "${DOCKER_CMD:-}" ]; then sudo -v || { echo "FATAL: sudo tidak tersedia"; return 1; }; fi
  if [ "${1:-}" = "--hanya-terapkan-roles" ]; then terapkan_roles; return $?; fi
  if [ "${1:-}" = "--terapkan-roles" ]; then terapkan_roles || return 1; fi
  trap bersihkan EXIT
  siapkan_pgpass || { echo "FATAL: gagal menyiapkan pgpass sementara"; return 1; }

  echo "== Atribut peran =="
  cek_nilai kyrion_app "jumlah peran kyrion_ddl, kyrion_app, kyrion_agent, kyrion_indexer" \
    "SELECT count(*) FROM pg_roles WHERE rolname IN ('kyrion_ddl','kyrion_app','kyrion_agent','kyrion_indexer');" 4
  cek_nilai kyrion_app "peran dengan superuser/createrole/createdb/replication/bypassrls" \
    "SELECT count(*) FROM pg_roles WHERE rolname IN ('kyrion_ddl','kyrion_app','kyrion_agent','kyrion_indexer') AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls);" 0
  cek_nilai kyrion_ddl "tabel public yang pemiliknya bukan kyrion_ddl" \
    "SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tableowner <> 'kyrion_ddl';" 0
  tampil kyrion_app "Hak per tabel (tingkat tabel)" \
    "SELECT grantee, table_name, string_agg(privilege_type, ',' ORDER BY privilege_type) AS hak FROM information_schema.role_table_grants WHERE grantee IN ('kyrion_app','kyrion_agent','kyrion_indexer') GROUP BY grantee, table_name ORDER BY grantee, table_name;"
  tampil kyrion_app "Hak per kolom (UPDATE, SELECT tingkat kolom)" \
    "SELECT grantee, table_name, privilege_type, string_agg(column_name, ',' ORDER BY column_name) AS kolom FROM information_schema.column_privileges WHERE grantee IN ('kyrion_app','kyrion_agent','kyrion_indexer') AND table_name IN ('conversations','versions','index_jobs') AND privilege_type IN ('SELECT','UPDATE') GROUP BY grantee, table_name, privilege_type ORDER BY grantee, table_name, privilege_type;"
  tampil kyrion_app "Peran non-sistem" \
    "SELECT rolname, rolsuper, rolcreaterole, rolcreatedb, rolreplication, rolbypassrls, rolcanlogin FROM pg_roles WHERE rolname NOT LIKE 'pg\\_%' ORDER BY rolname;"

  echo "== kyrion_app: yang harus ditolak =="
  cek_tolak kyrion_app "CREATE TABLE" "CREATE TABLE uji_peran_tmp (x int);"
  cek_tolak kyrion_app "CREATE ROLE" "CREATE ROLE uji_peran_tmp;"
  cek_tolak kyrion_app "UPDATE audit_logs" "UPDATE audit_logs SET keterangan = keterangan WHERE false;"
  cek_tolak kyrion_app "DELETE audit_logs" "DELETE FROM audit_logs WHERE false;"
  cek_tolak kyrion_app "TRUNCATE audit_logs" "BEGIN; TRUNCATE audit_logs; ROLLBACK;"
  cek_tolak kyrion_app "DELETE signing_keys" "DELETE FROM signing_keys WHERE false;"
  cek_tolak kyrion_app "SELECT _prisma_migrations" "SELECT 1 FROM _prisma_migrations LIMIT 1;"
  cek_tolak kyrion_app "SELECT document_chunks" "SELECT 1 FROM document_chunks LIMIT 1;"
  cek_tolak kyrion_app "INSERT document_chunks" "INSERT INTO document_chunks (ordinal) SELECT 0 WHERE false;"
  cek_tolak kyrion_app "UPDATE document_chunks" "UPDATE document_chunks SET heading = heading WHERE false;"
  cek_tolak kyrion_app "DELETE document_chunks" "DELETE FROM document_chunks WHERE false;"
  cek_tolak kyrion_app "TRUNCATE document_chunks" "BEGIN; TRUNCATE document_chunks; ROLLBACK;"
  cek_tolak kyrion_app "UPDATE index_jobs" "UPDATE index_jobs SET attempts = attempts WHERE false;"
  cek_tolak kyrion_app "DELETE index_jobs" "DELETE FROM index_jobs WHERE false;"
  cek_tolak kyrion_app "DELETE conversations" "DELETE FROM conversations WHERE false;"
  cek_tolak kyrion_app "UPDATE conversations.owner_id" "UPDATE conversations SET owner_id = owner_id WHERE false;"
  cek_tolak kyrion_app "UPDATE messages" "UPDATE messages SET content = content WHERE false;"
  cek_tolak kyrion_app "DELETE messages" "DELETE FROM messages WHERE false;"
  cek_tolak kyrion_app "UPDATE percobaan_tanya" "UPDATE percobaan_tanya SET created_at = created_at WHERE false;"
  cek_tolak kyrion_app "DELETE percobaan_tanya" "DELETE FROM percobaan_tanya WHERE false;"
  cek_tolak kyrion_app "EXECUTE versi_berlaku_pada" "SELECT * FROM versi_berlaku_pada('00000000-0000-0000-0000-000000000000', '2026-01-01');"

  echo "== kyrion_app: yang harus berhasil =="
  cek_ok kyrion_app "SELECT conversations, messages, index_jobs" \
    "SELECT (SELECT count(*) FROM conversations) + (SELECT count(*) FROM messages) + (SELECT count(*) FROM index_jobs);"
  cek_ok kyrion_app "INSERT percakapan dan pesan, UPDATE title/deleted_at/deleted_by_admin_at/updated_at (dibatalkan)" \
    "BEGIN; INSERT INTO users (email, name) VALUES ('uji-percakapan@contoh.invalid', 'Uji'); WITH u AS (SELECT id FROM users WHERE email = 'uji-percakapan@contoh.invalid'), c AS (INSERT INTO conversations (owner_id, title) SELECT id, 'uji' FROM u RETURNING id) INSERT INTO messages (conversation_id, role, content) SELECT id, 'PENGGUNA', 'tes' FROM c; UPDATE conversations SET title = 'uji2', deleted_at = now(), deleted_by_admin_at = now(), updated_at = now() WHERE title = 'uji'; ROLLBACK;"
  cek_ok kyrion_app "INSERT index_jobs lewat rantai kategori, regulasi, versi (dibatalkan)" \
    "BEGIN; WITH k AS (INSERT INTO categories (name, slug) VALUES ('Uji', 'uji-ij-tmp') RETURNING id), r AS (INSERT INTO regulations (slug, name, category_id) SELECT 'uji-ij-tmp', 'Uji', id FROM k RETURNING id), v AS (INSERT INTO versions (regulation_id, version_number, effective_date) SELECT id, '1', '2026-01-01' FROM r RETURNING id) INSERT INTO index_jobs (version_id) SELECT id FROM v; ROLLBACK;"
  cek_ok kyrion_app "INSERT dan SELECT percobaan_tanya (dibatalkan)" \
    "BEGIN; WITH u AS (INSERT INTO users (email, name) VALUES ('uji-percobaan@contoh.invalid', 'Uji') RETURNING id) INSERT INTO percobaan_tanya (user_id) SELECT id FROM u; SELECT count(*) FROM percobaan_tanya; ROLLBACK;"
  cek_ok kyrion_app "SELECT audit_logs" "SELECT count(*) FROM audit_logs;"
  cek_ok kyrion_app "SELECT signing_keys" "SELECT count(*) FROM signing_keys;"
  cek_audit_insert
  cek_ok kyrion_app "DML normal pada categories (INSERT, UPDATE, DELETE, dibatalkan)" \
    "BEGIN; INSERT INTO categories (name, slug) VALUES ('Uji peran DB', 'uji-peran-db-tmp'); UPDATE categories SET name = 'Uji peran DB 2' WHERE slug = 'uji-peran-db-tmp'; DELETE FROM categories WHERE slug = 'uji-peran-db-tmp'; ROLLBACK;"

  echo "== kyrion_agent: yang harus ditolak =="
  cek_tolak kyrion_agent "SELECT conversations" "SELECT 1 FROM conversations LIMIT 1;"
  cek_tolak kyrion_agent "INSERT conversations" "INSERT INTO conversations (title) SELECT 'x' WHERE false;"
  cek_tolak kyrion_agent "SELECT messages" "SELECT 1 FROM messages LIMIT 1;"
  cek_tolak kyrion_agent "INSERT messages" "INSERT INTO messages (content) SELECT 'x' WHERE false;"
  cek_tolak kyrion_agent "UPDATE messages" "UPDATE messages SET content = content WHERE false;"
  cek_tolak kyrion_agent "DELETE messages" "DELETE FROM messages WHERE false;"
  cek_tolak kyrion_agent "INSERT document_chunks" "INSERT INTO document_chunks (ordinal) SELECT 0 WHERE false;"
  cek_tolak kyrion_agent "UPDATE document_chunks" "UPDATE document_chunks SET heading = heading WHERE false;"
  cek_tolak kyrion_agent "INSERT index_jobs" "INSERT INTO index_jobs (attempts) SELECT 0 WHERE false;"
  cek_tolak kyrion_agent "UPDATE index_jobs" "UPDATE index_jobs SET attempts = attempts WHERE false;"
  cek_tolak kyrion_agent "SELECT audit_logs" "SELECT 1 FROM audit_logs LIMIT 1;"
  cek_tolak kyrion_agent "INSERT audit_logs" "INSERT INTO audit_logs (object_type) SELECT 'x' WHERE false;"
  cek_tolak kyrion_agent "SELECT users" "SELECT 1 FROM users LIMIT 1;"
  cek_tolak kyrion_agent "SELECT sessions" "SELECT 1 FROM sessions LIMIT 1;"
  cek_tolak kyrion_agent "SELECT accounts" "SELECT 1 FROM accounts LIMIT 1;"
  cek_tolak kyrion_agent "SELECT versions.signature" "SELECT signature FROM versions LIMIT 1;"
  cek_tolak kyrion_agent "SELECT versions.file_key" "SELECT file_key FROM versions LIMIT 1;"
  cek_tolak kyrion_agent "SELECT percobaan_tanya" "SELECT 1 FROM percobaan_tanya LIMIT 1;"
  cek_tolak kyrion_agent "CREATE TABLE" "CREATE TABLE uji_peran_tmp (x int);"
  echo "== kyrion_agent: yang harus berhasil =="
  cek_ok kyrion_agent "SELECT categories, regulations, document_chunks, index_jobs" \
    "SELECT (SELECT count(*) FROM categories) + (SELECT count(*) FROM regulations) + (SELECT count(*) FROM document_chunks) + (SELECT count(*) FROM index_jobs);"
  cek_ok kyrion_agent "SELECT kolom versions yang diizinkan" \
    "SELECT id, regulation_id, version_number, effective_date, status, created_at FROM versions LIMIT 1;"
  cek_ok kyrion_agent "EXECUTE versi_berlaku_pada" \
    "SELECT count(*) FROM versi_berlaku_pada('00000000-0000-0000-0000-000000000000', '2026-01-01');"
  cek_ok kyrion_agent "pencarian eksak embedding <=> (tanpa indeks ANN)" \
    "SELECT count(*) FROM (SELECT 1 FROM document_chunks ORDER BY embedding <=> array_fill(0::real, ARRAY[768])::vector(768) LIMIT 1) s;"

  echo "== kyrion_indexer: yang harus ditolak =="
  cek_tolak kyrion_indexer "UPDATE document_chunks" "UPDATE document_chunks SET heading = heading WHERE false;"
  cek_tolak kyrion_indexer "INSERT index_jobs" "INSERT INTO index_jobs (attempts) SELECT 0 WHERE false;"
  cek_tolak kyrion_indexer "DELETE index_jobs" "DELETE FROM index_jobs WHERE false;"
  cek_tolak kyrion_indexer "UPDATE index_jobs.version_id" "UPDATE index_jobs SET version_id = version_id WHERE false;"
  cek_tolak kyrion_indexer "SELECT conversations" "SELECT 1 FROM conversations LIMIT 1;"
  cek_tolak kyrion_indexer "SELECT messages" "SELECT 1 FROM messages LIMIT 1;"
  cek_tolak kyrion_indexer "INSERT messages" "INSERT INTO messages (content) SELECT 'x' WHERE false;"
  cek_tolak kyrion_indexer "SELECT users" "SELECT 1 FROM users LIMIT 1;"
  cek_tolak kyrion_indexer "SELECT audit_logs" "SELECT 1 FROM audit_logs LIMIT 1;"
  cek_tolak kyrion_indexer "UPDATE audit_logs" "UPDATE audit_logs SET keterangan = keterangan WHERE false;"
  cek_tolak kyrion_indexer "DELETE audit_logs" "DELETE FROM audit_logs WHERE false;"
  cek_tolak kyrion_indexer "UPDATE versions" "UPDATE versions SET status = status WHERE false;"
  cek_tolak kyrion_indexer "EXECUTE versi_berlaku_pada" "SELECT * FROM versi_berlaku_pada('00000000-0000-0000-0000-000000000000', '2026-01-01');"
  cek_tolak kyrion_indexer "SELECT percobaan_tanya" "SELECT 1 FROM percobaan_tanya LIMIT 1;"
  cek_tolak kyrion_indexer "CREATE TABLE" "CREATE TABLE uji_peran_tmp (x int);"
  echo "== kyrion_indexer: yang harus berhasil =="
  cek_ok kyrion_indexer "SELECT kolom verifikasi versions (termasuk signature), signing_keys, document_chunks, index_jobs" \
    "SELECT (SELECT count(*) FROM (SELECT signature, integrity_tag, file_sha256, approved_at FROM versions) a) + (SELECT count(*) FROM signing_keys) + (SELECT count(*) FROM document_chunks) + (SELECT count(*) FROM index_jobs);"
  cek_ok kyrion_indexer "DELETE document_chunks dan UPDATE kolom status index_jobs" \
    "BEGIN; DELETE FROM document_chunks WHERE false; UPDATE index_jobs SET status = status, updated_at = now() WHERE false; ROLLBACK;"
  cek_ok kyrion_indexer "INSERT audit_logs GAGAL_VERIFIKASI tanpa pelaku (dibatalkan)" \
    "BEGIN; INSERT INTO audit_logs (actor_id, action, object_type, object_id, keterangan) VALUES (NULL, 'GAGAL_VERIFIKASI', 'version', '00000000-0000-0000-0000-000000000000', 'uji peran DB'); ROLLBACK;"
  cek_tolak_pola kyrion_indexer "INSERT audit_logs tanpa pelaku untuk aksi lain" \
    "INSERT INTO audit_logs (actor_id, action, object_type, object_id) VALUES (NULL, 'PENGESAHAN', 'version', '00000000-0000-0000-0000-000000000000');" "audit_logs_actor_check"

  echo "== kyrion_ddl =="
  cek_ok kyrion_ddl "CREATE EXTENSION IF NOT EXISTS vector saat ekstensi sudah ada (menjawab [CEK] rencana 4a)" \
    "BEGIN; CREATE EXTENSION IF NOT EXISTS vector; ROLLBACK;"
  cek_ok kyrion_ddl "login dan SELECT users" "SELECT count(*) FROM users;"
  cek_ok kyrion_ddl "DDL: CREATE, ALTER (tabel yang ada), DROP (dibatalkan)" \
    "BEGIN; CREATE TABLE uji_ddl_tmp (id int); ALTER TABLE uji_ddl_tmp ADD COLUMN y int; DROP TABLE uji_ddl_tmp; ALTER TABLE categories ADD COLUMN uji_tmp int; ROLLBACK;"
  cek_tolak kyrion_ddl "CREATE ROLE (bukan CREATEROLE)" "CREATE ROLE uji_peran_tmp;"

  echo
  echo "Ringkasan: $LULUS lulus, $GAGAL gagal, selesai $(ts) (UTC)"
  echo "Belum diuji di skrip ini: alur aplikasi sebagai kyrion_app, layanan agen, dan indexer nyata. prisma migrate deploy sebagai kyrion_ddl diuji oleh deploy/db/uji-kontainer-sementara.sh."
  [ "$GAGAL" -eq 0 ]
}

utama "$@" 2>&1 | tee "$KELUARAN"
exit "${PIPESTATUS[0]}"

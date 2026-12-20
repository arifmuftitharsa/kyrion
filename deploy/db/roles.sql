-- Peran DB terpisah untuk Kyrion (sec-0.3, R-13, T-18). Idempotent: aman dijalankan ulang.
--
-- kyrion_ddl : pemilik objek di skema public; dipakai migrasi (prisma migrate deploy), seed, dan kelola-kunci.
-- kyrion_app : dipakai aplikasi; hanya DML pada tabel yang dibutuhkan, tanpa CREATE, tanpa superuser.
-- kyrion_agent : layanan tanya-jawab (services/ai); hanya membaca regulasi, potongan, antrean, dan EXECUTE fungsi versi berlaku.
-- kyrion_indexer : indexer; membaca versi untuk verifikasi, menulis potongan, memperbarui antrean, menambah audit.
--
-- Dijalankan sebagai superuser bootstrap (POSTGRES_USER) di database aplikasi. Kata sandi TIDAK ada di berkas ini;
-- diisi lewat variabel psql ddl_pw, app_pw, agent_pw, indexer_pw (lihat deploy/db/uji-negatif-peran.sh --terapkan-roles).
-- Menjalankan ulang berarti merotasi kata sandi keempat peran ke nilai variabel saat itu.
-- Urutan pada database baru: roles.sql -> prisma migrate deploy (kyrion_ddl) -> roles.sql lagi. Pada jalan pertama
-- tabel belum ada, jadi bagian hak per tabel dilewati; hak itu baru terpasang pada jalan kedua.
-- Tidak mengubah, menghapus, atau membaca data tabel; hanya kepemilikan objek dan hak akses.

\set ON_ERROR_STOP on

-- Gagal tertutup bila variabel kosong, tidak diisi, atau terlalu pendek (minimal 24 karakter).
\if :{?ddl_pw}
\else
  \echo 'FATAL: variabel psql ddl_pw belum diisi'
  SELECT 1/0;
\endif
\if :{?app_pw}
\else
  \echo 'FATAL: variabel psql app_pw belum diisi'
  SELECT 1/0;
\endif
\if :{?agent_pw}
\else
  \echo 'FATAL: variabel psql agent_pw belum diisi'
  SELECT 1/0;
\endif
\if :{?indexer_pw}
\else
  \echo 'FATAL: variabel psql indexer_pw belum diisi'
  SELECT 1/0;
\endif
SELECT (length(:'ddl_pw') >= 24 AND length(:'app_pw') >= 24
        AND length(:'agent_pw') >= 24 AND length(:'indexer_pw') >= 24) AS pw_ok \gset
\if :pw_ok
\else
  \echo 'FATAL: kata sandi peran harus minimal 24 karakter'
  SELECT 1/0;
\endif

-- 1. Peran. Atribut ditegaskan ulang pada setiap jalan agar penyimpangan terkoreksi.
SELECT format('CREATE ROLE kyrion_ddl LOGIN PASSWORD %L', :'ddl_pw')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kyrion_ddl') \gexec
SELECT format('CREATE ROLE kyrion_app LOGIN PASSWORD %L', :'app_pw')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kyrion_app') \gexec

SELECT format('CREATE ROLE kyrion_agent LOGIN PASSWORD %L', :'agent_pw')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kyrion_agent') \gexec
SELECT format('CREATE ROLE kyrion_indexer LOGIN PASSWORD %L', :'indexer_pw')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kyrion_indexer') \gexec

SELECT format('ALTER ROLE kyrion_ddl LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', :'ddl_pw') \gexec
SELECT format('ALTER ROLE kyrion_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', :'app_pw') \gexec
SELECT format('ALTER ROLE kyrion_agent LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', :'agent_pw') \gexec
SELECT format('ALTER ROLE kyrion_indexer LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', :'indexer_pw') \gexec

-- 2. Hak tingkat database dan skema. PUBLIC dicabut (termasuk TEMPORARY dan CREATE); hanya CONNECT diberikan.
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO kyrion_ddl, kyrion_app, kyrion_agent, kyrion_indexer', current_database()) \gexec

REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO kyrion_ddl;
REVOKE ALL ON SCHEMA public FROM kyrion_app, kyrion_agent, kyrion_indexer;
GRANT USAGE ON SCHEMA public TO kyrion_app, kyrion_agent, kyrion_indexer;

-- 2b. Ekstensi pgvector (kolom embedding). Dibuat di sini oleh superuser: kyrion_ddl tidak punya CREATE pada database.
--     Harus ada sebelum prisma migrate deploy.
CREATE EXTENSION IF NOT EXISTS vector SCHEMA public;

-- 3. Kepemilikan: semua tabel, sequence, view, dan enum di public dipindah ke kyrion_ddl
--    (termasuk _prisma_migrations). Data tidak tersentuh.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.relname, c.relkind
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'S', 'v', 'm')
      AND pg_get_userbyid(c.relowner) <> 'kyrion_ddl'
  LOOP
    EXECUTE format('ALTER %s public.%I OWNER TO kyrion_ddl',
      CASE r.relkind WHEN 'S' THEN 'SEQUENCE' WHEN 'v' THEN 'VIEW' WHEN 'm' THEN 'MATERIALIZED VIEW' ELSE 'TABLE' END,
      r.relname);
  END LOOP;
  FOR r IN
    SELECT t.typname
    FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typtype = 'e'
      AND pg_get_userbyid(t.typowner) <> 'kyrion_ddl'
  LOOP
    EXECUTE format('ALTER TYPE public.%I OWNER TO kyrion_ddl', r.typname);
  END LOOP;
END
$$;

-- 4. Hak per tabel: mulai dari nol, lalu beri hanya yang dibutuhkan. Dilewati bila migrasi belum dijalankan
--    (database baru, jalan pertama): GRANT pada tabel yang belum ada akan menggagalkan skrip.
--    Penanda: objek paket skema (percobaan_tanya, index_jobs, versi_berlaku_pada) sudah ada, berarti tabel lain juga ada.
--    Kolom deleted_by_admin_at ikut diperiksa: tanpa itu GRANT kolom gagal sesudah REVOKE (database belum dimigrasi).
SELECT (to_regclass('public.percobaan_tanya') IS NOT NULL
        AND to_regclass('public.index_jobs') IS NOT NULL
        AND to_regprocedure('public.versi_berlaku_pada(uuid,date)') IS NOT NULL
        AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                    AND table_name = 'conversations' AND column_name = 'deleted_by_admin_at')) AS ada_tabel \gset
\if :ada_tabel
-- 4a. kyrion_app. Daftar diturunkan dari pembacaan kode apps/web (belum diuji terhadap aplikasi berjalan).
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM kyrion_app, kyrion_agent, kyrion_indexer;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM kyrion_app, kyrion_agent, kyrion_indexer;

GRANT SELECT, INSERT, UPDATE, DELETE ON categories, regulations, versions, changes TO kyrion_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON sessions, accounts, verifications TO kyrion_app;
GRANT SELECT, INSERT, UPDATE ON users TO kyrion_app;
-- Log audit hanya ditambah dan dibaca (PRD F-15, T-18). Tanpa UPDATE, DELETE, TRUNCATE.
GRANT SELECT, INSERT ON audit_logs TO kyrion_app;
-- Kunci publik penandatangan: aplikasi hanya membaca; penulisan lewat kelola-kunci (peran kyrion_ddl).
GRANT SELECT ON signing_keys TO kyrion_app;
-- Percakapan (F-43): hanya apps/web yang menulis; hapus lunak saja, owner_id tidak bisa diubah. Pesan hanya ditambah.
GRANT SELECT, INSERT ON conversations, messages TO kyrion_app;
GRANT UPDATE (title, deleted_at, deleted_by_admin_at, updated_at) ON conversations TO kyrion_app;
-- Batas laju asisten (F-45): percobaan hanya ditambah dan dibaca.
GRANT SELECT, INSERT ON percobaan_tanya TO kyrion_app;
-- Antrean indeks (F-44): app menambah baris saat pengesahan dan membaca status; indexer yang mengubah.
GRANT SELECT, INSERT ON index_jobs TO kyrion_app;
-- document_chunks dan _prisma_migrations tidak diberi hak apa pun.

-- 4b. kyrion_agent: hanya membaca. Tanpa hak apa pun pada conversations, messages, users, sessions, audit_logs.
--     Kolom versions: created_at ikut karena fungsi versi_berlaku_pada (SECURITY INVOKER) memakainya untuk urutan.
GRANT SELECT ON categories, regulations, document_chunks, index_jobs TO kyrion_agent;
GRANT SELECT (id, regulation_id, version_number, effective_date, status, created_at) ON versions TO kyrion_agent;
REVOKE ALL ON FUNCTION public.versi_berlaku_pada(uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.versi_berlaku_pada(uuid, date) TO kyrion_agent;

-- 4c. kyrion_indexer: membaca versi untuk verifikasi, menulis potongan, memperbarui antrean, menambah audit.
GRANT SELECT ON categories, regulations, signing_keys TO kyrion_indexer;
GRANT SELECT (id, regulation_id, version_number, effective_date, status, file_key, file_name, file_size,
              file_sha256, integrity_tag, signature, signing_key_id, approved_by_id, approved_at)
  ON versions TO kyrion_indexer;
GRANT SELECT, INSERT, DELETE ON document_chunks TO kyrion_indexer;
GRANT SELECT ON index_jobs TO kyrion_indexer;
GRANT UPDATE (status, failure_reason, attempts, started_at, finished_at, updated_at) ON index_jobs TO kyrion_indexer;
-- Hanya INSERT (kegagalan verifikasi, pelaku NULL); tanpa SELECT, UPDATE, DELETE.
GRANT INSERT ON audit_logs TO kyrion_indexer;
\else
\echo 'Tabel belum lengkap (migrasi belum dijalankan): hak per tabel dilewati. Jalankan ulang roles.sql setelah prisma migrate deploy.'
\endif

-- 5. Tabel baru dari migrasi (dibuat kyrion_ddl) otomatis mendapat DML untuk kyrion_app.
--    Migrasi yang membuat tabel append-only atau tabel sensitif wajib mencabut hak itu secara eksplisit.
ALTER DEFAULT PRIVILEGES FOR ROLE kyrion_ddl IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kyrion_app;

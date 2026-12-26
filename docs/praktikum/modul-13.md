# Dokumen Teknis Modul 13 — Container, Deployment, dan CI/CD

Nama/NIM : Arif Mufti Tharsa / 105224041
Repositori : github.com/arifmuftitharsa/kyrion
URL produksi (HTTPS) : https://kyrion.app
Tautan run CI terakhir : https://github.com/arifmuftitharsa/kyrion/actions/runs/51729607059

## 1. Konfigurasi dan Secrets

Sifat "lokasi" berarti nilainya hanya alamat berkas, sedangkan isi berkasnya rahasia. Di produksi, rahasia aplikasi dibaca dari berkas Docker secrets di `/srv/kyrion/secrets`; pengaturan lain dari `kyrion.env` dan `seed.env` di `/srv/kyrion/env`. CI hanya memakai nilai tiruan dan tidak memakai GitHub secrets.

| Nama | Kegunaan | Sifat | Lokal | CI | Produksi |
|---|---|---|---|---|---|
| POSTGRES_USER, POSTGRES_DB | akun dan nama basis data | tidak | .env root | uji / kyrion_uji (tiruan) | kyrion.env |
| POSTGRES_PASSWORD | kata sandi basis data | rahasia | .env root | tiruan | kyrion.env |
| DATABASE_URL | koneksi web, migrasi, seed | rahasia | .env.local | tiruan | secret kyrion_database_url (app), kyrion.env (tools) |
| KYRION_AGENT_DB_URL | koneksi asisten, peran terbatas | rahasia | sesi terminal | tidak dipakai | secret kyrion_agent_db_url |
| KYRION_INDEXER_DB_URL | koneksi indexer, peran terbatas | rahasia | sesi terminal | tiruan di job ai | secret kyrion_indexer_db_url |
| KYRION_UJI_DB_URL, KYRION_TEST_DATABASE_URL | basis data uji | rahasia | .env.test | tiruan | tidak ada |
| BETTER_AUTH_SECRET | kunci sesi dan hash OTP | rahasia | .env.local | tiruan | secret kyrion_better_auth_secret |
| BETTER_AUTH_URL | alamat resmi aplikasi | tidak | .env.local | http://localhost | kyrion.env (https://kyrion.app) |
| ADMIN_SEED_EMAIL | email Admin pertama | tidak | .env.local | tidak dipakai | seed.env |
| EMAIL_ADAPTER, EMAIL_FROM | cara kirim OTP dan alamat pengirim | tidak | .env.local | .env.test | kyrion.env |
| MAILTRAP_API_TOKEN | token pengirim email | rahasia | .env.local | kosong | secret kyrion_mailtrap_api_token |
| MAILTRAP_SANDBOX_ID | kotak uji email | tidak | .env.local | kosong | kosong |
| KYRION_STORAGE_DIR | folder PDF | tidak | .env.local | .env.test | kyrion.env |
| KYRION_MASTER_KEY_FILE | lokasi kunci induk HMAC | lokasi | .env.local | kosong | kyrion.env, isi kunci lewat secret |
| KYRION_SIGNING_KEY_FILE | lokasi kunci tanda tangan | lokasi | .env.local | kosong | kyrion.env, berkas di /srv/kyrion/keys |
| KYRION_KEYRING_FILE | lokasi daftar kunci publik | tidak | .env.local | kosong | kyrion.env |
| KYRION_AI_URL | alamat layanan asisten | tidak | .env.local | kosong atau tiruan | compose.vm.yaml |
| KYRION_AI_TOKEN | token web ke asisten | rahasia | .env.local | kosong atau tiruan | secret kyrion_ai_token |
| GOOGLE_API_KEY | kunci API Gemini | rahasia | sesi terminal | tidak dipakai | secret kyrion_gemini_api_key |
| KYRION_MODEL_*, KYRION_SALIN_MODEL | pilihan model | tidak | bawaan kode | bawaan kode | bawaan kode |
| KYRION_POLLING_DETIK, KYRION_EMBED_* | pengaturan indexer | tidak | bawaan kode | bawaan kode | bawaan kode |
| NODE_ENV | mode aplikasi | tidak | diatur Next.js | diatur Next.js | production |

Keluaran `git ls-files | grep env` (tidak ada `.env` atau `.env.local` yang terlacak):

```
.env.example
apps/web/.env.example
apps/web/.env.test.example
apps/web/lib/data/penandatangan-env.test.ts
apps/web/lib/data/penandatangan-env.ts
apps/web/lib/data/verifikasi-env.ts
docs/api/bruno/environments/lokal.bru
security/monitoring/versions.env
```

## 2. Container

![Tahap Dockerfile dan layanan Compose](img/modul-13-01-container.png)

| Tahap | Isi dan alasan |
|---|---|
| `deps` | `npm ci` dari lockfile. Dipisah supaya cache dipakai lagi selama `package-lock.json` tidak berubah. |
| `build` | `prisma generate` dan `next build` dengan nilai tiruan. Menghasilkan `.next/standalone`. |
| `tools` | Salinan hasil build lengkap untuk `prisma migrate deploy`. Sekali jalan, bukan layanan. |
| `runtime` | Hanya `server.js`, dependensi yang terlacak, `.next/static`, dan entrypoint. Berjalan sebagai UID 10001 tanpa npm. |

Isi `apps/web/.dockerignore`:

```
node_modules
.next
.vitest
storage
.env*
!.env.example
*.tsbuildinfo
generated
coverage
```

Dependensi lokal, hasil build, berkas `.env`, dan PDF di `storage` tidak ikut ke konteks build, sehingga rahasia dan data tidak masuk image. Folder `.git` berada di atas `apps/web`, jadi memang di luar konteks.

**Alasan memakai `output: "standalone"`.** Next.js melacak berkas yang benar-benar diimpor server lalu menyalinnya ke `.next/standalone` beserta `server.js`. Image akhir tidak perlu membawa seluruh `node_modules` produksi, sehingga lebih kecil dan permukaan serangnya berkurang. `.next/static` tidak ikut tersalin otomatis, jadi disalin terpisah.

Ukuran image (`docker image ls`):

```
IMAGE                      ID             DISK USAGE   CONTENT SIZE   EXTRA
kyrion-web:modul13         ddd0de57e002        316MB         78.2MB   U
kyrion-web:modul13-tools   0ad60e1cc687       1.51GB          319MB   U
```

Image aplikasi (`kyrion-web:modul13`) 316 MB di disk dengan isi 78,2 MB. Image `tools`, yang membawa hasil build lengkap beserta seluruh dependensi, 1,51 GB (isi 319 MB).

Uji di laptop memakai [`compose.modul13.yaml`](https://github.com/arifmuftitharsa/kyrion/blob/0b646b507eb11c2170ac3f4d3b1dbf52e191142f/compose.modul13.yaml) (sudah dihapus dari `main`; basis data kosong sekali pakai, tanpa data asli). `docker compose -f compose.modul13.yaml ps -a` dan respons `/api/health` saat basis data hidup:

```
NAME                       IMAGE                                                                                       COMMAND                  SERVICE   CREATED          STATUS                      PORTS
kyrion-modul13-db-1        pgvector/pgvector@sha256:ab49524d18df7200b74ac9a475e1db6297fc1eb57da4c214c63d10ecc4b754fa   "docker-entrypoint.s…"   db        33 seconds ago   Up 33 seconds (healthy)     5432/tcp
kyrion-modul13-migrate-1   kyrion-web:modul13-tools                                                                    "docker-entrypoint.s…"   migrate   33 seconds ago   Exited (0) 26 seconds ago
kyrion-modul13-web-1       kyrion-web:modul13                                                                          "node server.js"         web       33 seconds ago   Up 25 seconds (healthy)     127.0.0.1:3200->3000/tcp

HTTP/1.1 200 OK
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
Vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding
cache-control: no-store
content-type: application/json
Date: Fri, 25 Dec 2026 04:38:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"status":"ok"}
```

Saat layanan `db` dihentikan:

```
NAME                       IMAGE                                                                                       COMMAND                  SERVICE   CREATED              STATUS                          PORTS
kyrion-modul13-db-1        pgvector/pgvector@sha256:ab49524d18df7200b74ac9a475e1db6297fc1eb57da4c214c63d10ecc4b754fa   "docker-entrypoint.s…"   db        About a minute ago   Exited (0) 45 seconds ago
kyrion-modul13-migrate-1   kyrion-web:modul13-tools                                                                    "docker-entrypoint.s…"   migrate   About a minute ago   Exited (0) About a minute ago
kyrion-modul13-web-1       kyrion-web:modul13                                                                          "node server.js"         web       About a minute ago   Up About a minute (unhealthy)   127.0.0.1:3200->3000/tcp

HTTP/1.1 503 Service Unavailable
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
Vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding
cache-control: no-store
content-type: application/json
Date: Fri, 25 Dec 2026 04:39:49 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"status":"unavailable"}
```

`/api/health` hanya menjalankan `SELECT 1` dan menjawab `ok` (200) atau `unavailable` (503) tanpa rincian galat, karena endpoint ini terbuka tanpa login.

## 3. Migrasi Basis Data

Keluaran `prisma migrate deploy` di Compose (laptop):

```
migrate-1  | Loaded Prisma config from prisma.config.ts.
migrate-1  |
migrate-1  | Prisma schema loaded from prisma/schema.prisma.
migrate-1  | Datasource "db": PostgreSQL database "kyrion", schema "public" at "db:5432"
migrate-1  |
migrate-1  | 19 migrations found in prisma/migrations
migrate-1  |
migrate-1  | Applying migration `20261024092703_init`
migrate-1  | Applying migration `20261025010554_kategori`
migrate-1  | Applying migration `20261025045220_users`
migrate-1  | Applying migration `20261025052017_berkas_versi`
migrate-1  | Applying migration `20261025102950_perubahan_versi`
migrate-1  | Applying migration `20261101140000_integritas_versi`
migrate-1  | Applying migration `20261113031249_audit_dan_pengesahan`
migrate-1  | Applying migration `20261113083954_better_auth_tabel_inti`
migrate-1  | Applying migration `20261113154720_hapus_password_hash`
migrate-1  | Applying migration `20261115093400_tanda_tangan_dan_kunci`
migrate-1  | Applying migration `20261210075818_percakapan`
migrate-1  | Applying migration `20261210080832_potongan`
migrate-1  | Applying migration `20261210081155_antrean_indeks`
migrate-1  | Applying migration `20261210081404_audit_enum`
migrate-1  | Applying migration `20261210081417_audit_actor_nullable`
migrate-1  | Applying migration `20261210082102_fungsi_versi_berlaku`
migrate-1  | Applying migration `20261217175855_percobaan_tanya`
migrate-1  | Applying migration `20261220000000_percakapan_hapus_admin`
migrate-1  | Applying migration `20261220000001_audit_buka_percakapan`
migrate-1  |
migrate-1  | The following migration(s) have been applied:
migrate-1  |
migrate-1  | migrations/
migrate-1  |   └─ 20261024092703_init/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261025010554_kategori/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261025045220_users/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261025052017_berkas_versi/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261025102950_perubahan_versi/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261101140000_integritas_versi/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261113031249_audit_dan_pengesahan/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261113083954_better_auth_tabel_inti/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261113154720_hapus_password_hash/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261115093400_tanda_tangan_dan_kunci/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261210075818_percakapan/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261210080832_potongan/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261210081155_antrean_indeks/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261210081404_audit_enum/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261210081417_audit_actor_nullable/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261210082102_fungsi_versi_berlaku/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261217175855_percobaan_tanya/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261220000000_percakapan_hapus_admin/
migrate-1  |     └─ migration.sql
migrate-1  |   └─ 20261220000001_audit_buka_percakapan/
migrate-1  |     └─ migration.sql
migrate-1  |
migrate-1  | All migrations have been successfully applied.
```

Keluaran di produksi:

```
Loaded Prisma config from prisma.config.ts.

Datasource "db": PostgreSQL database "kyrion", schema "public" at "db:5432"
Prisma schema loaded from prisma/schema.prisma.

19 migrations found in prisma/migrations


No pending migrations to apply.
```

Keluaran ini dari `bash deploy/pasang.sh 010d37e` pada 25 Desember 2026. Tidak ada migrasi tertunda karena basis data produksi sudah memuat ke-19 migrasi dari pemasangan sebelumnya.

Ringkasan uji asap dari pemasangan yang sama:

```
2 dari 2 layanan sehat
indexer running 0, seharusnya running 0
/masuk 200, seharusnya 200
/ 307, seharusnya 307
/api/v1/regulations 401, seharusnya 401
== SELESAI: 010d37e berjalan di https://kyrion.app
```

Produksi hanya memakai `migrate deploy`, yang menjalankan berkas migrasi yang sudah ditinjau dan ada di Git. `migrate dev` membuat migrasi baru dan bisa meminta reset basis data. `db push` mengubah skema tanpa berkas migrasi, sehingga tidak ada riwayat dan perubahan yang menghapus data sulit ditinjau.

## 4. Continuous Integration

![Alur CI dan deployment](img/modul-13-02-ci-deploy.png)

Isi `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:

# Izin minimal: CI hanya perlu membaca kode, jadi token tidak bisa menulis apa pun
# bila ada langkah atau dependensi yang disusupi.
permissions:
  contents: read

# Satu proses per ref. Run lama dibatalkan hanya untuk pull request; run di main
# dibiarkan selesai agar setiap commit di main punya hasil uji lengkap.
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

jobs:
  web:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    defaults:
      run:
        working-directory: apps/web
    # Nilai TIRUAN, sama dengan tahap build di apps/web/Dockerfile. Bukan rahasia dan
    # tidak dipakai runtime; hanya agar prisma generate dan next build bisa memvalidasi
    # konfigurasi. Sengaja tanpa secrets GitHub.
    env:
      DATABASE_URL: postgresql://build:build@localhost:5432/build
      BETTER_AUTH_SECRET: build-only-dummy-secret-not-for-runtime-0000
      BETTER_AUTH_URL: http://localhost:3000
    steps:
      # Action di-pin ke hash commit, bukan tag: tag bisa dipindah ke kode lain
      # (risiko rantai pasok), hash tidak. persist-credentials: false agar token
      # tidak tertinggal di .git/config untuk langkah berikutnya.
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false

      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: 24
          cache: npm
          cache-dependency-path: apps/web/package-lock.json

      - run: npm ci
      # Client Prisma ada di /generated (di-ignore git), jadi harus dibuat sebelum lint/tsc/test.
      - run: npx prisma generate
      # Membuat next-env.d.ts dan tipe rute di mesin bersih supaya tsc tidak bergantung
      # pada berkas lokal yang di-ignore git.
      - run: npx next typegen
      - run: npm run lint
      - run: npx tsc --noEmit
      - run: npm test
      - run: npm run build
      - run: bash ../../deploy/uji/11-pasang-tiruan.sh
      - run: bash ../../deploy/uji/12-compose-produksi.sh

  # Uji yang butuh PostgreSQL sungguhan dan peramban. Tidak digabung ke job web agar
  # kegagalan lint atau tipe tetap terlihat cepat.
  integrasi:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    defaults:
      run:
        working-directory: apps/web
    # Akun basis data TIRUAN: hanya ada di runner ini dan hilang bersamanya.
    env:
      POSTGRES_USER: uji
      POSTGRES_PASSWORD: uji
      POSTGRES_DB: kyrion_uji
      DATABASE_URL: postgresql://uji:uji@127.0.0.1:5433/kyrion_uji
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false

      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: 24
          cache: npm
          cache-dependency-path: apps/web/package-lock.json

      - run: npm ci
      - run: npx prisma generate
      # compose.yaml dipakai langsung agar versi PostgreSQL di CI sama dengan pengembangan.
      - run: docker compose -f ../../compose.yaml up -d --wait db
      - run: sed 's/USER_DB:KATA_SANDI_DB/uji:uji/' .env.test.example > .env.test
      - run: npm run db:uji
      - run: npm run test:integrasi
      - run: npx playwright install --with-deps --only-shell chromium firefox webkit
      - run: npm run e2e
      # Kontainer sementara sendiri: roles.sql, migrasi sebagai kyrion_ddl, lalu uji izin tiap peran.
      - run: bash ../../deploy/db/uji-kontainer-sementara.sh

  ai:
    runs-on: ubuntu-24.04
    timeout-minutes: 15
    # Akun dan sandi TIRUAN, sama seperti di job integrasi.
    env:
      POSTGRES_USER: uji
      POSTGRES_PASSWORD: uji
      POSTGRES_DB: kyrion_uji
      SANDI_PERAN: sandi-peran-tiruan-khusus-ci-0000
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false

      # Tanpa basis data, uji bertanda "integrasi" dilewati diam-diam.
      - name: PostgreSQL, migrasi, dan peran
        run: |
          db() { docker compose exec -T db psql -U uji -d kyrion_uji -X -q -v ON_ERROR_STOP=1 "$@"; }
          docker compose up -d --wait db
          for f in apps/web/prisma/migrations/*/migration.sql; do db < "$f"; done
          db -v ddl_pw="$SANDI_PERAN" -v app_pw="$SANDI_PERAN" -v agent_pw="$SANDI_PERAN" \
            -v indexer_pw="$SANDI_PERAN" < deploy/db/roles.sql

      # Image dibaca dari Dockerfile agar tes dan runtime tidak bisa berbeda.
      - name: pytest services/ai
        run: |
          image="$(sed -n 's/^ARG PYTHON_IMAGE=//p' services/ai/Dockerfile)"
          [[ "$image" == python:*@sha256:* ]] || { echo "PYTHON_IMAGE tidak terbaca" >&2; exit 1; }
          docker run --rm --network host \
            --user "$(id -u):$(id -g)" \
            -e KYRION_UJI_DB_URL=postgresql://uji:uji@127.0.0.1:5433/kyrion_uji \
            -e KYRION_INDEXER_DB_URL="postgresql://kyrion_indexer:$SANDI_PERAN@127.0.0.1:5433/kyrion_uji" \
            -e HOME=/tmp -e PYTHONDONTWRITEBYTECODE=1 \
            -v "$GITHUB_WORKSPACE:/repo:ro" -w /repo/services/ai \
            "$image" sh -ec '
              python -m venv /tmp/venv
              /tmp/venv/bin/pip install --require-hashes --only-binary=:all: --no-cache-dir \
                -r requirements.lock -r requirements-dev.lock
              /tmp/venv/bin/python -m pytest -p no:cacheprovider
            '
```

Di job `web`, `npm ci` harus lebih dulu, lalu `prisma generate` karena client Prisma tidak disimpan di Git dan dibutuhkan lint, pemeriksaan tipe, dan uji. Lint, `tsc`, dan uji unit ditaruh sebelum build karena lebih cepat gagal. Uji yang butuh PostgreSQL dan peramban dipisah ke job `integrasi`: migrasi basis data uji, uji integrasi, lalu E2E. Job `ai` menguji layanan Python.

- Run hijau: https://github.com/arifmuftitharsa/kyrion/actions/runs/51729607059 (commit `e4192e5`)
- Run merah yang disengaja: https://github.com/arifmuftitharsa/kyrion/actions/runs/51728873812 (commit `959f8b2`)
- Perbaikannya: di `app/api/health/route.test.ts`, harapan status saat basis data mati sengaja diubah dari 503 menjadi 200. Job `web` gagal dan tombol merge di PR #77 terkunci. Perubahan itu dibatalkan dengan `git revert` (commit `e4192e5`), lalu run hijau di atas berjalan.

Aturan status check wajib pada `main`:

![Status check wajib web, integrasi, dan ai](img/modul-13-03-ruleset.png)

## 5. Deployment dan Uji Asap

**Platform:** Oracle Cloud Always Free (VM ARM) dengan Docker Compose dan PostgreSQL dikelola sendiri, Nginx, serta Let's Encrypt. Alasannya: aplikasi butuh penyimpanan berkas yang menetap, layanan asisten Python, dan pgvector dalam satu jaringan internal tanpa membuka port basis data.

Kuota yang diawasi (periksa lagi di konsol masing-masing):

| Layanan | Batas paket gratis |
|---|---|
| Oracle Always Free | 2 OCPU, 12 GB RAM, 200 GB disk, 10 TB egress per bulan |
| Gemini API | 15 request per menit dan 500 per hari per model |
| Mailtrap Email API | 4.000 email per bulan, 150 per hari |

Deployment dijalankan di server dengan `bash deploy/pasang.sh <commit>`: memeriksa CI, mencadangkan data, membangun image, migrasi, mengganti layanan, lalu uji asap. Bila uji asap gagal, image sebelumnya dipasang lagi.

Pengalihan HTTP ke HTTPS:

```
HTTP/1.1 301 Moved Permanently
Server: nginx
Date: Fri, 25 Dec 2026 05:25:01 GMT
Content-Type: text/html
Content-Length: 162
Connection: keep-alive
Location: https://kyrion.app/
```

Header keamanan:

```
HTTP/1.1 200 OK
Server: nginx
Date: Fri, 25 Dec 2026 05:25:01 GMT
Content-Type: text/html; charset=utf-8
Connection: keep-alive
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
Vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding
Link: </_next/static/media/07a39a8a4660cc7c-s.p.0r6juujl39pe6.woff2>; rel=preload; as="font"; crossorigin=""; type="font/woff2", </_next/static/media/605ce01b664af129-s.p.0wgildi0cnwt9.woff2>; rel=preload; as="font"; crossorigin=""; type="font/woff2"
Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate
Strict-Transport-Security: max-age=31536000
```

`/api/health`:

```
HTTP/1.1 200 OK
Server: nginx
Date: Fri, 25 Dec 2026 05:25:02 GMT
Content-Type: application/json
Transfer-Encoding: chunked
Connection: keep-alive
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
Vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding
cache-control: no-store
Strict-Transport-Security: max-age=31536000

{"status":"ok"}
```

Endpoint terlindungi tanpa sesi:

```
HTTP/1.1 401 Unauthorized
Server: nginx
Date: Fri, 25 Dec 2026 05:25:02 GMT
Content-Type: application/problem+json
Transfer-Encoding: chunked
Connection: keep-alive
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
Vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding
cache-control: no-store
Strict-Transport-Security: max-age=31536000

{"type":"/problems/unauthenticated","title":"Belum masuk","status":401,"detail":"Perlu masuk.","instance":"/api/v1/regulations"}
```

Cookie sesi dengan atribut Secure (nilai cookie disamarkan):

![Cookie sesi dengan HttpOnly, Secure, dan SameSite=Lax; nilai ditutup](img/modul-13-04-cookie.png)

## 6. Kendala dan Penyelesaian

- Kerangka modul mensyaratkan `output: "standalone"` dan `/api/health` yang belum ada di Kyrion. Keduanya ditambahkan di modul ini.
- Uji cakupan penjaga rute gagal begitu `/api/health` ditambahkan, karena setiap rute wajib memakai penjaga. Rute ini didaftarkan sebagai pengecualian tertulis dengan alasannya.
- `compose.vm.yaml` membutuhkan berkas rahasia di `/srv/kyrion`, jadi tidak bisa dijalankan di laptop Windows. Dibuat `compose.modul13.yaml` untuk menguji image produksi secara lokal.

- Saat pemasangan di server, koneksi SSH terputus ketika image sedang dibangun, sebelum layanan diganti. Setelah tersambung lagi, `pasang.sh` dijalankan ulang dan selesai.

## 7. Catatan Pemanfaatan AI

- **Alat:** Claude.
- **Perintah utama:** menganalisis kerangka terhadap isi repository, menambahkan yang belum ada, dan menyusun draf dokumen ini beserta dua gambar.
- **Bagian yang digunakan:** `app/api/health` dan ujinya, `output: "standalone"`, perubahan `Dockerfile`, `compose.modul13.yaml`, dua gambar, dan draf teks.
- **Cara memverifikasi:** saya membangun image dengan `docker compose -f compose.modul13.yaml up -d --build`, memeriksa 19 migrasi berhasil diterapkan, lalu memanggil `/api/health` saat basis data hidup (200) dan dihentikan (503). Saya memeriksa run CI merah dan hijau di PR #77, memasang commit `010d37e` di server, lalu menjalankan `curl` ke https://kyrion.app dan memeriksa atribut cookie di DevTools. Keluaran bukti di dokumen ini berasal dari perintah yang saya jalankan atau dari repository.

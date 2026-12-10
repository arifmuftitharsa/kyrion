-- CreateEnum
CREATE TYPE "index_job_status" AS ENUM ('MENUNGGU', 'BERJALAN', 'SELESAI', 'GAGAL');

-- CreateTable
CREATE TABLE "index_jobs" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "version_id" UUID NOT NULL,
    "status" "index_job_status" NOT NULL DEFAULT 'MENUNGGU',
    "failure_reason" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMPTZ(3),
    "finished_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "index_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "index_jobs_version_id_key" ON "index_jobs"("version_id");

-- CreateIndex
CREATE INDEX "index_jobs_status_created_at_idx" ON "index_jobs"("status", "created_at");

-- AddForeignKey
ALTER TABLE "index_jobs" ADD CONSTRAINT "index_jobs_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Manual: alasan gagal terisi tepat saat status GAGAL, dan pendek.
ALTER TABLE "index_jobs" ADD CONSTRAINT "index_jobs_failure_reason_check"
  CHECK (("status" = 'GAGAL') = ("failure_reason" IS NOT NULL)
         AND ("failure_reason" IS NULL OR char_length("failure_reason") <= 500));

-- Manual: waktu selesai terisi tepat saat status SELESAI atau GAGAL.
ALTER TABLE "index_jobs" ADD CONSTRAINT "index_jobs_finished_at_check"
  CHECK (("status" IN ('SELESAI', 'GAGAL')) = ("finished_at" IS NOT NULL));

-- Manual: jumlah percobaan tidak negatif.
ALTER TABLE "index_jobs" ADD CONSTRAINT "index_jobs_attempts_check"
  CHECK ("attempts" >= 0);

-- Manual: apps/web hanya menambah baris (saat pengesahan) dan membaca status; indexer yang mengubah.
-- UPDATE dan DELETE otomatis untuk kyrion_app (ALTER DEFAULT PRIVILEGES di roles.sql) dicabut; dibungkus agar
-- shadow DB/CI tanpa peran tidak gagal. roles.sql tetap sumber kebenaran hak.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kyrion_app') THEN
    REVOKE UPDATE, DELETE ON "index_jobs" FROM kyrion_app;
  END IF;
END
$$;

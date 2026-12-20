-- AlterTable
ALTER TABLE "conversations" ADD COLUMN "deleted_by_admin_at" TIMESTAMPTZ(3);

-- Manual: hak UPDATE per kolom untuk kolom baru (lihat migrasi percakapan). Dibungkus agar shadow
-- DB/CI tanpa peran tidak gagal. roles.sql tetap sumber kebenaran hak.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kyrion_app') THEN
    GRANT UPDATE ("deleted_by_admin_at") ON "conversations" TO kyrion_app;
  END IF;
END
$$;

-- CreateTable
CREATE TABLE "percobaan_tanya" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "percobaan_tanya_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "percobaan_tanya_user_id_created_at_idx" ON "percobaan_tanya"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "percobaan_tanya" ADD CONSTRAINT "percobaan_tanya_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Manual: percobaan hanya ditambah dan dibaca; bila bisa diubah atau dihapus, batas laju (F-45) bisa diakali.
-- DML otomatis untuk kyrion_app (ALTER DEFAULT PRIVILEGES di roles.sql) dipersempit di sini.
-- Dibungkus agar shadow DB/CI tanpa peran tidak gagal. roles.sql tetap sumber kebenaran hak.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kyrion_app') THEN
    REVOKE UPDATE, DELETE ON "percobaan_tanya" FROM kyrion_app;
  END IF;
END
$$;

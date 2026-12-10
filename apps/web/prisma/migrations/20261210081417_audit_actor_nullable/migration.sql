-- AlterTable
ALTER TABLE "audit_logs" ALTER COLUMN "actor_id" DROP NOT NULL;

-- Manual: pelaku boleh kosong hanya untuk aksi sistem GAGAL_VERIFIKASI (indexer, tanpa pengguna).
-- Nilai enum itu dibuat di migrasi sebelumnya (tidak boleh dipakai di transaksi yang sama).
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_check"
  CHECK ("actor_id" IS NOT NULL OR "action" = 'GAGAL_VERIFIKASI');

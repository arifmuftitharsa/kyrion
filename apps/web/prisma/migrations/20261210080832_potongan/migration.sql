-- Manual: ekstensi pgvector. Di dev/VM sudah dibuat superuser lewat roles.sql (baris ini no-op bernotis);
-- di shadow database migrate dev baris ini yang membuatnya. Harus sebelum kolom vector(768).
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateTable
CREATE TABLE "document_chunks" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "version_id" UUID NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "page_start" INTEGER NOT NULL,
    "page_end" INTEGER NOT NULL,
    "heading" TEXT,
    "chunk_hash" CHAR(64) NOT NULL,
    "embedding" vector(768) NOT NULL,
    "embedding_model" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "document_chunks_version_id_ordinal_key" ON "document_chunks"("version_id", "ordinal");

-- AddForeignKey
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Manual: urutan potongan tidak negatif.
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_ordinal_check"
  CHECK ("ordinal" >= 0);

-- Manual: halaman mulai >= 1 dan halaman akhir tidak sebelum halaman mulai.
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_halaman_check"
  CHECK ("page_start" >= 1 AND "page_end" >= "page_start");

-- Manual: chunk_hash = SHA-256 hex atas content (UTF-8). Indexer dan agen menghitung ulang dengan definisi yang sama.
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_chunk_hash_check"
  CHECK ("chunk_hash" = encode(sha256(convert_to("content", 'UTF8')), 'hex'));

-- Manual: tanpa indeks ANN (HNSW/IVFFlat); pencarian eksak `ORDER BY embedding <=> $1` pada satu version_id,
-- dilayani indeks unik (version_id, ordinal).

-- Manual: tabel ini hanya ditulis indexer dan dibaca agen; apps/web tidak memakainya. DML otomatis untuk
-- kyrion_app (ALTER DEFAULT PRIVILEGES di roles.sql) dicabut seluruhnya; dibungkus agar shadow DB/CI tanpa
-- peran tidak gagal. roles.sql tetap sumber kebenaran hak.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kyrion_app') THEN
    REVOKE ALL ON "document_chunks" FROM kyrion_app;
  END IF;
END
$$;

-- CreateEnum
CREATE TYPE "message_role" AS ENUM ('PENGGUNA', 'ASISTEN');

-- CreateEnum
CREATE TYPE "response_type" AS ENUM ('JAWABAN', 'TANYA_BALIK', 'TOLAK');

-- CreateTable
CREATE TABLE "conversations" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "owner_id" UUID NOT NULL,
    "title" TEXT,
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "conversation_id" UUID NOT NULL,
    "role" "message_role" NOT NULL,
    "response_type" "response_type",
    "content" TEXT NOT NULL,
    "citations" JSONB NOT NULL DEFAULT '[]',
    "response_ms" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "messages_conversation_id_created_at_idx" ON "messages"("conversation_id", "created_at");

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Manual: daftar percakapan milik sendiri (F-43) hanya memuat yang belum dihapus lunak.
CREATE INDEX "conversations_owner_aktif_idx" ON "conversations" ("owner_id", "updated_at" DESC) WHERE "deleted_at" IS NULL;

-- Manual: judul dipotong aplikasi pada 120 karakter.
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_title_len_check"
  CHECK ("title" IS NULL OR char_length("title") <= 120);

-- Manual: response_type terisi tepat untuk pesan ASISTEN.
ALTER TABLE "messages" ADD CONSTRAINT "messages_response_type_check"
  CHECK (("role" = 'ASISTEN') = ("response_type" IS NOT NULL));

-- Manual: sitasi berupa larik JSON; bentuk elemen divalidasi Zod di apps/web.
ALTER TABLE "messages" ADD CONSTRAINT "messages_citations_array_check"
  CHECK (jsonb_typeof("citations") = 'array');

-- Manual: pesan pengguna tanpa sitasi dan tanpa waktu respons.
ALTER TABLE "messages" ADD CONSTRAINT "messages_pengguna_polos_check"
  CHECK ("role" <> 'PENGGUNA' OR ("citations" = '[]'::jsonb AND "response_ms" IS NULL));

-- Manual: waktu respons tidak negatif.
ALTER TABLE "messages" ADD CONSTRAINT "messages_response_ms_check"
  CHECK ("response_ms" IS NULL OR "response_ms" >= 0);

-- Manual: percakapan hanya dihapus lunak dan pesan hanya ditambah. DML otomatis untuk kyrion_app
-- (ALTER DEFAULT PRIVILEGES di roles.sql) dipersempit di sini: conversations tanpa DELETE dan UPDATE
-- hanya pada title, deleted_at, updated_at (owner_id tidak bisa diubah); messages tanpa UPDATE dan DELETE.
-- Dibungkus agar shadow DB/CI tanpa peran tidak gagal. roles.sql tetap sumber kebenaran hak.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kyrion_app') THEN
    REVOKE UPDATE, DELETE ON "conversations" FROM kyrion_app;
    GRANT UPDATE ("title", "deleted_at", "updated_at") ON "conversations" TO kyrion_app;
    REVOKE UPDATE, DELETE ON "messages" FROM kyrion_app;
  END IF;
END
$$;

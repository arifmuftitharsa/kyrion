"use client";

import { useActionState } from "react";
import Tombol from "@/components/Tombol";
import type { StatusForm } from "@/lib/status-form";
import type { RagamTombol } from "@/lib/styles";

interface FormKonfirmasiProps {
  /** Server Action yang sudah diikat ke ID lewat .bind. */
  aksi: (sebelumnya: StatusForm) => Promise<StatusForm>;
  labelTombol: string;
  /** Teks tombol saat permintaan berjalan. */
  labelProses: string;
  ragam: RagamTombol;
  /** Nama tombol yang menyebut objeknya, bila teks yang tampil sama di beberapa baris. */
  namaAkses?: string;
  lang?: "en" | "id";
}

/** Satu tombol yang menjalankan Server Action, beserta pesan penolakannya. */
export default function FormKonfirmasi({
  aksi,
  labelTombol,
  labelProses,
  ragam,
  namaAkses,
  lang,
}: FormKonfirmasiProps) {
  const [status, kirim, pending] = useActionState(aksi, {});

  return (
    <form action={kirim}>
      <Tombol type="submit" ragam={ragam} menunggu={pending} aria-label={pending ? undefined : namaAkses} lang={lang}>
        {pending ? labelProses : labelTombol}
      </Tombol>
      <p role="status" className="max-w-72 text-sm text-red-ink not-empty:mt-2">
        {status.pesan}
      </p>
    </form>
  );
}

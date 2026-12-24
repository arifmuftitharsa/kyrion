"use client";

import { useActionState } from "react";
import Tombol from "@/components/Tombol";
import type { StatusForm } from "@/lib/status-form";

interface FormKonfirmasiProps {
  /** Server Action yang sudah diikat ke ID lewat .bind. */
  aksi: (sebelumnya: StatusForm) => Promise<StatusForm>;
  labelTombol: string;
  /** Teks tombol saat permintaan berjalan. */
  labelProses: string;
  /** Nama tombol yang menyebut objeknya, karena teks yang tampil sama di beberapa baris. */
  namaAkses: string;
}

/** Satu tombol di baris daftar yang menjalankan Server Action, beserta pesan penolakannya. */
export default function FormKonfirmasi({ aksi, labelTombol, labelProses, namaAkses }: FormKonfirmasiProps) {
  const [status, kirim, pending] = useActionState(aksi, {});

  return (
    <form action={kirim}>
      <Tombol type="submit" menunggu={pending} aria-label={pending ? undefined : namaAkses}>
        {pending ? labelProses : labelTombol}
      </Tombol>
      <p role="status" className="max-w-72 text-sm text-red-ink not-empty:mt-2">
        {status.pesan}
      </p>
    </form>
  );
}

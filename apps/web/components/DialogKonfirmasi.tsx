"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import Kabar from "@/components/Kabar";
import Tombol from "@/components/Tombol";
import { jalankanAksi } from "@/lib/aksi";
import type { StatusForm } from "@/lib/status-form";

interface DialogKonfirmasiProps {
  judul: string;
  /** Akibat tindakannya. */
  keterangan: string;
  labelTombol: string;
  /** Teks tombol saat permintaan berjalan. */
  labelProses: string;
  aksi: () => Promise<StatusForm>;
  onTutup: () => void;
}

/**
 * Dialog modal yang menanyakan sekali lagi sebelum menjalankan `aksi`; tampil selama komponennya dipasang.
 * Fokus awal di Cancel, kembali ke tombol asal setelah ditutup, dan Esc dikerjakan peramban.
 */
export default function DialogKonfirmasi({
  judul,
  keterangan,
  labelTombol,
  labelProses,
  aksi,
  onTutup,
}: DialogKonfirmasiProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [status, kirim, menunggu] = useActionState(() => jalankanAksi(aksi), {});
  const tutup = () => dialog.current?.close();

  useEffect(() => dialog.current?.showModal(), []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-judul`}
      aria-describedby={`${id}-keterangan`}
      onClose={onTutup}
      // Formulirnya menutupi seluruh kotak, jadi klik yang mengenai <dialog> sendiri pasti di luar kotak.
      onClick={(e) => e.target === e.currentTarget && tutup()}
      className={
        "m-auto w-[min(27rem,calc(100vw-2rem))] rounded-2xl bg-surface text-ink shadow-melayang backdrop:bg-ink/40"
      }
    >
      <form action={kirim} className="grid grid-cols-1 gap-3 p-6">
        <h2 id={`${id}-judul`} lang="en" className="text-lg/snug font-semibold tracking-tight">
          {judul}
        </h2>
        <p id={`${id}-keterangan`} className="text-ink-2">
          {keterangan}
        </p>
        {status.pesan && (
          <Kabar ragam="merah" ikon="circle-alert" role="alert">
            {status.pesan}
          </Kabar>
        )}
        <div className="mt-3 grid gap-2.5 min-[30rem]:flex min-[30rem]:justify-end">
          <Tombol onClick={tutup}>Cancel</Tombol>
          <Tombol type="submit" ragam="bahaya" menunggu={menunggu}>
            {menunggu ? labelProses : labelTombol}
          </Tombol>
        </div>
      </form>
    </dialog>
  );
}

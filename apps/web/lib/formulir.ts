"use client";

import { useActionState, useEffect, useRef, useState, useTransition, type SubmitEvent } from "react";
import { jalankanAksi } from "@/lib/aksi";
import type { StatusForm } from "@/lib/status-form";

const fokuskanYangSalah = (formulir: HTMLFormElement) =>
  formulir.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();

/**
 * Formulir untuk Server Action yang tidak pernah kehilangan isinya. React mengosongkan formulir setelah `action`-nya
 * selesai, termasuk PDF yang sudah dipilih, jadi pengirimannya dijalankan sendiri. `action` tetap dipasang untuk
 * peramban tanpa JavaScript: hasilnya datang sebagai status awal, termasuk `nilai` yang tadi diketik.
 */
export function useFormulir<S extends StatusForm>(
  aksi: (sebelumnya: Awaited<S>, data: FormData) => Promise<S>,
  awal: Awaited<S>,
) {
  const [statusAwal, action] = useActionState(aksi, awal);
  const [status, setStatus] = useState(statusAwal);
  const [menunggu, mulai] = useTransition();
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => fokuskanYangSalah(ref.current!), [status]);

  function onSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulir = e.currentTarget;
    // Yang sudah pasti ditolak, misalnya PDF terlalu besar, tidak dikirim.
    if (!formulir.checkValidity()) return fokuskanYangSalah(formulir);
    const data = new FormData(formulir);
    mulai(async () => {
      const hasil = await jalankanAksi(() => aksi(status, data));
      setStatus(hasil as Awaited<S>); // sama saja: S bukan Promise, tetapi TypeScript tidak menyimpulkannya
    });
  }

  return { status, nilai: statusAwal.nilai, menunggu, atribut: { ref, action, onSubmit, noValidate: true } };
}

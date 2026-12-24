"use client";

import type { ReactNode } from "react";
import Kabar from "@/components/Kabar";
import TautanTombol from "@/components/TautanTombol";
import Tombol from "@/components/Tombol";
import { useFormulir } from "@/lib/formulir";
import type { StatusForm } from "@/lib/status-form";
import { KELAS_FORMULIR } from "@/lib/styles";

export interface FormulirProps {
  /** Server Action, sudah diikat ke ID lewat .bind bila mengubah data yang ada. */
  aksi: (sebelumnya: StatusForm, data: FormData) => Promise<StatusForm>;
  /** Isi awal saat mengubah data yang ada; kosong saat menambah. */
  nilaiAwal?: Record<string, string>;
  labelTombol: string;
  /** Alamat tombol Cancel. */
  batal: string;
}

/** Rangka formulir Admin: isiannya dari `children`, lalu pesan kegagalan, tombol simpan, dan Cancel. */
export default function Formulir({
  aksi,
  nilaiAwal,
  labelTombol,
  batal,
  children,
}: FormulirProps & { children: (status: StatusForm, nilai: StatusForm["nilai"]) => ReactNode }) {
  const { status, nilai, menunggu, atribut } = useFormulir(aksi, { nilai: nilaiAwal });

  return (
    <form {...atribut} className={KELAS_FORMULIR}>
      {children(status, nilai)}
      {/* Isian yang salah sudah dijelaskan di bawah isiannya. */}
      {status.pesan && !status.galat && (
        <Kabar ragam="merah" ikon="circle-alert" role="alert">
          {status.pesan}
        </Kabar>
      )}
      <div className="flex flex-wrap items-center gap-2.5">
        <Tombol type="submit" ragam="utama" diFormulir menunggu={menunggu}>
          {menunggu ? "Saving…" : labelTombol}
        </Tombol>
        <TautanTombol href={batal} ragam="polos" diFormulir>
          Cancel
        </TautanTombol>
      </div>
    </form>
  );
}

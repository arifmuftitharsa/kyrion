"use client";

import { useState } from "react";
import { periksaBerkas } from "@/app/admin/verifikasi/actions";
import type { StatusPeriksa } from "@/app/admin/verifikasi/status";
import AreaUnggah from "@/components/AreaUnggah";
import HasilVerifikasiBerkas from "@/components/HasilVerifikasiBerkas";
import Ikon from "@/components/Ikon";
import Kabar from "@/components/Kabar";
import Tombol from "@/components/Tombol";
import { useFormulir } from "@/lib/formulir";
import { KELAS_FORMULIR } from "@/lib/styles";

export default function FormPeriksaBerkas() {
  const { status, menunggu, atribut } = useFormulir<StatusPeriksa>(periksaBerkas, {});
  // Hasil untuk PDF sebelumnya tidak boleh tampil di samping nama PDF yang baru dipilih.
  const [usang, setUsang] = useState<StatusPeriksa>();
  const { galatBerkas, pesan, hasil } = status === usang ? {} : status;

  return (
    <>
      <form {...atribut} className={KELAS_FORMULIR}>
        <AreaUnggah
          bantu="Paling besar 10 MB. Berkas tidak disimpan."
          galat={galatBerkas}
          onGanti={() => setUsang(status)}
          terkunci={menunggu}
        />
        {pesan && (
          <Kabar ragam="merah" ikon="circle-alert" role="alert">
            {pesan}
          </Kabar>
        )}
        <Tombol type="submit" ragam="utama" diFormulir menunggu={menunggu} className="justify-self-start">
          <Ikon nama="shield-check" />
          {menunggu ? "Checking…" : "Verify"}
        </Tombol>
      </form>
      <div role="status" className="grid grid-cols-1 gap-4">
        {hasil && <HasilVerifikasiBerkas hasil={hasil} />}
      </div>
    </>
  );
}

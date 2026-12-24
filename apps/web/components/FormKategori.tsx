"use client";

import Formulir, { type FormulirProps } from "@/components/Formulir";
import Kolom from "@/components/Kolom";

const AKIBAT_GANTI_NAMA = "Kalau nama diubah, tautan lama yang menyaring kategori ini tidak berlaku lagi.";

export default function FormKategori(props: FormulirProps) {
  return (
    <Formulir {...props}>
      {({ galat }, nilai) => (
        <Kolom id="name" label="Nama kategori" bantu={props.nilaiAwal && AKIBAT_GANTI_NAMA} galat={galat?.name?.[0]}>
          {(atribut) => <input {...atribut} name="name" maxLength={50} autoComplete="off" defaultValue={nilai?.name} />}
        </Kolom>
      )}
    </Formulir>
  );
}

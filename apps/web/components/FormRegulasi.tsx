"use client";

import Formulir, { type FormulirProps } from "@/components/Formulir";
import Kolom from "@/components/Kolom";

const AKIBAT_GANTI_NAMA =
  "Kalau nama diubah, alamat halamannya ikut berubah dan tautan lama tidak berlaku lagi.";

interface FormRegulasiProps extends FormulirProps {
  /** Pilihan kategori dari basis data; tidak pernah kosong. */
  kategori: { id: string; name: string }[];
}

export default function FormRegulasi({ kategori, ...formulir }: FormRegulasiProps) {
  return (
    <Formulir {...formulir}>
      {({ galat }, nilai) => (
        <>
          <Kolom
            id="name"
            label="Nama regulasi"
            bantu={formulir.nilaiAwal && AKIBAT_GANTI_NAMA}
            galat={galat?.name?.[0]}
          >
            {(atribut) => (
              <input {...atribut} name="name" maxLength={120} autoComplete="off" defaultValue={nilai?.name} />
            )}
          </Kolom>

          <Kolom id="categoryId" label="Kategori" galat={galat?.categoryId?.[0]}>
            {(atribut) => (
              <select {...atribut} name="categoryId" defaultValue={nilai?.categoryId ?? ""}>
                <option value="">Pilih kategori</option>
                {kategori.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
            )}
          </Kolom>

          <Kolom id="description" label="Deskripsi" opsional galat={galat?.description?.[0]}>
            {(atribut) => (
              <textarea
                {...atribut}
                name="description"
                rows={3}
                maxLength={300}
                defaultValue={nilai?.description}
              />
            )}
          </Kolom>
        </>
      )}
    </Formulir>
  );
}

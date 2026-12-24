"use client";

import Formulir, { type FormulirProps } from "@/components/Formulir";
import Kolom from "@/components/Kolom";
import { SUMBER_PERUBAHAN_LABEL } from "@/lib/types";

export default function FormPerubahan(props: FormulirProps) {
  return (
    <Formulir {...props}>
      {({ galat }, nilai) => (
        <>
          <Kolom id="description" label="Deskripsi perubahan" galat={galat?.description?.[0]}>
            {(atribut) => (
              <textarea
                {...atribut}
                name="description"
                rows={4}
                maxLength={500}
                defaultValue={nilai?.description}
              />
            )}
          </Kolom>

          <Kolom id="source" label="Sumber" galat={galat?.source?.[0]}>
            {(atribut) => (
              <select {...atribut} name="source" defaultValue={nilai?.source ?? ""}>
                <option value="">Pilih sumber</option>
                {Object.entries(SUMBER_PERUBAHAN_LABEL).map(([sumber, label]) => (
                  <option key={sumber} value={sumber}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </Kolom>

          <Kolom
            id="page"
            label="Halaman"
            opsional
            bantu="Halaman di dokumen sumber, 1 sampai 10000."
            galat={galat?.page?.[0]}
          >
            {(atribut) => (
              <input
                {...atribut}
                name="page"
                inputMode="numeric"
                maxLength={5}
                autoComplete="off"
                defaultValue={nilai?.page}
                className={`${atribut.className} max-w-28`}
              />
            )}
          </Kolom>
        </>
      )}
    </Formulir>
  );
}

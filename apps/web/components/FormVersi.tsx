"use client";

import { useState, type ReactNode } from "react";
import AreaUnggah from "@/components/AreaUnggah";
import Formulir, { type FormulirProps } from "@/components/Formulir";
import Galat from "@/components/Galat";
import Kolom from "@/components/Kolom";
import { NAMA_BULAN } from "@/lib/domain/tanggal";
import type { StatusForm } from "@/lib/status-form";

interface FormVersiProps extends FormulirProps {
  /** Berkas yang sudah tersimpan; ukurannya sudah diformat halaman. */
  berkasSaatIni?: { nama: string; ukuran: string };
}

export default function FormVersi({ berkasSaatIni, ...formulir }: FormVersiProps) {
  // Kiriman yang PDF-nya sudah diganti lagi, jadi galat berkasnya tidak berlaku untuk PDF yang baru.
  const [usang, setUsang] = useState<StatusForm>();

  return (
    <Formulir {...formulir}>
      {(status, nilai) => {
        const { galat } = status;
        return (
          <>
            <Kolom
              id="versionNumber"
              label="Nomor versi"
              bantu="Tulis sesuai dokumennya, misalnya 2024/2025, 2025, atau 11."
              galat={galat?.versionNumber?.[0]}
            >
              {(atribut) => (
                <input
                  {...atribut}
                  name="versionNumber"
                  maxLength={30}
                  autoComplete="off"
                  defaultValue={nilai?.versionNumber}
                />
              )}
            </Kolom>

            <TanggalBerlaku galat={galat} nilai={nilai} />

            <Kolom id="changeSummary" label="Ringkasan perubahan" opsional galat={galat?.changeSummary?.[0]}>
              {(atribut) => (
                <textarea
                  {...atribut}
                  name="changeSummary"
                  rows={3}
                  maxLength={500}
                  defaultValue={nilai?.changeSummary}
                />
              )}
            </Kolom>

            <AreaUnggah
              opsional
              tersimpan={berkasSaatIni}
              galat={status === usang ? undefined : galat?.berkas?.[0]}
              onGanti={() => setUsang(status)}
            />
          </>
        );
      }}
    </Formulir>
  );
}

/** Tiga isian terpisah, supaya urutan hari dan bulan tidak bergantung pada bahasa peramban. */
function TanggalBerlaku({ galat, nilai }: Pick<StatusForm, "galat" | "nilai">) {
  // Tanggal yang tidak ada di kalender, misalnya 31 Juni, menandai ketiganya.
  const mustahil = galat?.effectiveDate?.[0];
  const pesan = galat?.effectiveDay?.[0] ?? galat?.effectiveMonth?.[0] ?? galat?.effectiveYear?.[0] ?? mustahil;
  const atribut = (nama: "effectiveDay" | "effectiveMonth" | "effectiveYear") => ({
    id: nama,
    name: nama,
    className: "isian",
    autoComplete: "off",
    defaultValue: nilai?.[nama] ?? "",
    "aria-invalid": galat?.[nama] || mustahil ? (true as const) : undefined,
    "aria-describedby": pesan && "effectiveDate-galat",
  });

  return (
    <fieldset className="grid min-w-0 grid-cols-1 gap-1.5">
      <legend className="pb-1.5 text-sm font-medium">Tanggal mulai berlaku</legend>
      <div
        className={
          "grid grid-cols-[3.75rem_minmax(0,1fr)_5rem] gap-2 " +
          "min-[23rem]:grid-cols-[4.5rem_minmax(0,11rem)_6rem] min-[23rem]:gap-2.5"
        }
      >
        <BagianTanggal id="effectiveDay" label="Tanggal">
          <input {...atribut("effectiveDay")} inputMode="numeric" maxLength={2} />
        </BagianTanggal>
        <BagianTanggal id="effectiveMonth" label="Bulan">
          <select {...atribut("effectiveMonth")}>
            <option value="">Pilih bulan</option>
            {NAMA_BULAN.map((nama, i) => (
              <option key={nama} value={i + 1}>
                {nama}
              </option>
            ))}
          </select>
        </BagianTanggal>
        <BagianTanggal id="effectiveYear" label="Tahun">
          <input {...atribut("effectiveYear")} inputMode="numeric" maxLength={4} />
        </BagianTanggal>
      </div>
      {pesan && <Galat id="effectiveDate-galat">{pesan}</Galat>}
    </fieldset>
  );
}

function BagianTanggal({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1.5">
      <label htmlFor={id} className="text-sm text-ink-2">
        {label}
      </label>
      {children}
    </div>
  );
}

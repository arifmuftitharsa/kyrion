"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import Ikon from "@/components/Ikon";
import Kolom from "@/components/Kolom";
import { PESAN_UKURAN_MAKS, melebihiBatasUkuran } from "@/lib/domain/berkas-pdf";
import { formatUkuranBerkas } from "@/lib/format";

const KOSONG = "grid-cols-1 justify-items-center gap-1 border-dashed px-4 py-7 text-center";
const TERISI = "grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3.5";

interface AreaUnggahProps {
  opsional?: boolean;
  /** Berkas yang sudah tersimpan; yang baru dipilih akan menggantikannya. */
  tersimpan?: { nama: string; ukuran: string };
  bantu?: string;
  /** Penolakan dari server untuk kiriman terakhir. */
  galat?: string;
  /** Berkas lain dipilih, jadi hasil kiriman terakhir tidak berlaku lagi. */
  onGanti?: () => void;
  /** Kiriman sedang diproses: berkas tidak dapat diganti, supaya hasilnya tidak salah pasangan. */
  terkunci?: boolean;
}

/**
 * Isian "berkas": PDF dipilih atau diseret ke seluruh bidangnya. Ukurannya diperiksa sebelum dikirim, dengan batas
 * dan pesan yang sama dengan server, karena permintaan di atas batas proxy terpotong sebelum sampai ke validasinya.
 */
export default function AreaUnggah({
  opsional,
  tersimpan,
  bantu = "Paling besar 10 MB",
  galat,
  onGanti,
  terkunci,
}: AreaUnggahProps) {
  const masukan = useRef<HTMLInputElement>(null);
  const [berkas, setBerkas] = useState<File>();
  const [diseret, setDiseret] = useState(false);
  const pesan = berkas && melebihiBatasUkuran(berkas.size) ? PESAN_UKURAN_MAKS : galat;
  const warnaGaris = berkas ? "border-line-2" : "border-control";

  // Berkas yang dipilih sebelum JavaScript siap belum terlihat namanya.
  useEffect(() => {
    if (masukan.current?.files?.length) masukan.current.dispatchEvent(new Event("change", { bubbles: true }));
  }, []);

  function saatDipilih(e: ChangeEvent<HTMLInputElement>) {
    const dipilih = e.target.files?.[0];
    e.target.setCustomValidity(dipilih && melebihiBatasUkuran(dipilih.size) ? PESAN_UKURAN_MAKS : "");
    setBerkas(dipilih);
    onGanti?.();
  }

  return (
    <Kolom id="berkas" label="Berkas PDF" opsional={opsional} galat={pesan}>
      {({ id, "aria-invalid": salah, "aria-describedby": idGalat }) => (
        <>
          {tersimpan && (
            <div className="flex gap-2.5 rounded-lg border border-line-2 px-3 py-2.5 text-sm">
              <span className="text-ink-2">
                <Ikon nama="file-text" ukuran={20} />
              </span>
              <div className="min-w-0 wrap-anywhere">
                <p className="font-medium">{tersimpan.nama}</p>
                <p className="text-ink-2">{tersimpan.ukuran}</p>
              </div>
            </div>
          )}
          <div
            onDragEnter={() => setDiseret(true)}
            onDragLeave={() => setDiseret(false)}
            onDrop={() => setDiseret(false)}
            className={
              "relative grid rounded-kartu border-[1.5px] wrap-anywhere transition-colors hover:bg-ground " +
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue " +
              `${salah ? "border-red" : warnaGaris} ${berkas ? TERISI : KOSONG} ` +
              (diseret ? "bg-fill" : "")
            }
          >
            <span className={berkas ? "text-ink-2" : "pb-1.5 text-ink-2"}>
              <Ikon nama="file-up" ukuran={24} />
            </span>
            <p className="font-medium">
              {berkas?.name ?? (tersimpan ? "Pilih PDF baru untuk mengganti" : "Pilih PDF atau seret ke sini")}
            </p>
            <p id={`${id}-bantu`} className="text-sm text-ink-2">
              {berkas ? formatUkuranBerkas(berkas.size) : bantu}
            </p>
            <input
              ref={masukan}
              id={id}
              name="berkas"
              type="file"
              accept="application/pdf,.pdf"
              disabled={terkunci}
              aria-invalid={salah}
              aria-describedby={[`${id}-bantu`, idGalat].filter(Boolean).join(" ")}
              onChange={saatDipilih}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
          </div>
        </>
      )}
    </Kolom>
  );
}

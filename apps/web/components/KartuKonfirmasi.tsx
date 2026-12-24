"use client";

import { useActionState } from "react";
import Ikon, { type NamaIkon } from "@/components/Ikon";
import Kabar from "@/components/Kabar";
import Kartu from "@/components/Kartu";
import Rincian, { type BarisRincian } from "@/components/Rincian";
import TautanTombol from "@/components/TautanTombol";
import Tombol from "@/components/Tombol";
import type { StatusForm } from "@/lib/status-form";

interface KartuKonfirmasiProps {
  /** Yang akan diubah. */
  data: BarisRincian[];
  /** Akibat tindakannya. */
  akibat: string;
  /** Server Action yang sudah diikat ke ID lewat .bind. */
  aksi: (sebelumnya: StatusForm) => Promise<StatusForm>;
  /** "bahaya" untuk yang menghapus atau membatalkan. */
  ragam: "utama" | "bahaya";
  ikon: NamaIkon;
  labelTombol: string;
  /** Teks tombol saat permintaan berjalan. */
  labelProses: string;
  /** Bahasa label tombolnya; istilah resmi berbahasa Indonesia. */
  lang?: "en" | "id";
  batal: string;
  labelBatal?: string;
}

/** Isi halaman konfirmasi untuk tindakan resmi: apa yang diubah, akibatnya, lalu tombolnya. */
export default function KartuKonfirmasi({
  data,
  akibat,
  aksi,
  ragam,
  ikon,
  labelTombol,
  labelProses,
  lang,
  batal,
  labelBatal = "Cancel",
}: KartuKonfirmasiProps) {
  const [status, kirim, menunggu] = useActionState(aksi, {});

  return (
    <Kartu>
      <Rincian data={data} />
      <Kabar ragam={ragam === "bahaya" ? "merah" : "kuning"} ikon="triangle-alert">
        {akibat}
      </Kabar>
      <form action={kirim} className="grid grid-cols-1 gap-4.5">
        {status.pesan && (
          <Kabar ragam="merah" ikon="circle-alert" role="alert">
            {status.pesan}
          </Kabar>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <Tombol type="submit" ragam={ragam} diFormulir menunggu={menunggu} lang={lang}>
            <Ikon nama={ikon} />
            {menunggu ? labelProses : labelTombol}
          </Tombol>
          <TautanTombol href={batal} ragam="polos" diFormulir>
            {labelBatal}
          </TautanTombol>
        </div>
      </form>
    </Kartu>
  );
}

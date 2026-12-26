"use client";

import { useEffect, useRef, useState, useTransition, type SubmitEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { bacaPercakapan, type PesanTersimpan } from "@/app/admin/percakapan/actions";
import JawabanAsisten from "@/components/JawabanAsisten";
import Kabar from "@/components/Kabar";
import KepalaHalaman from "@/components/KepalaHalaman";
import Kolom from "@/components/Kolom";
import PesanPengguna from "@/components/PesanPengguna";
import TautanTombol from "@/components/TautanTombol";
import Tombol from "@/components/Tombol";
import { KELAS_FORMULIR } from "@/lib/styles";

const DAFTAR = "/admin/percakapan";
const KEMBALI = { href: DAFTAR, label: "User chats" };

/** Isi percakapan baca saja; semua teks dirender sebagai teks biasa. */
export function IsiPercakapan({ daftar }: { daftar: PesanTersimpan[] }) {
  return (
    <div className="grid max-w-176 grid-cols-1 gap-6">
      {daftar.map((p) =>
        p.role === "PENGGUNA" ? (
          <PesanPengguna key={p.id} isi={p.content} dibacaAdmin />
        ) : (
          <JawabanAsisten key={p.id} status={p.responseType} jawaban={p.content} sitasi={p.sitasi} />
        ),
      )}
    </div>
  );
}

/** Isi halaman Open chat: alasan dulu, baru percakapannya. Isinya hanya ada di jawaban aksi yang diaudit (F-47). */
export default function FormBacaPercakapan({ id, maksAlasan }: { id: string; maksAlasan: number }) {
  const [daftar, setDaftar] = useState<PesanTersimpan[]>();
  const [tanpaAlasan, setTanpaAlasan] = useState(false);
  const [gagal, setGagal] = useState("");
  const [menunggu, mulai] = useTransition();
  const isian = useRef<HTMLTextAreaElement>(null);

  // Formulir yang tadinya memegang fokus sudah diganti isi percakapan.
  useEffect(() => {
    if (daftar) document.getElementById("konten")?.focus();
  }, [daftar]);

  function kirim(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const alasan = isian.current!.value;
    setGagal("");
    setTanpaAlasan(!alasan.trim());
    if (!alasan.trim()) return isian.current!.focus();

    mulai(async () => {
      try {
        const hasil = await bacaPercakapan({ id, alasan });
        if (hasil.ok) setDaftar(hasil.daftar);
        else setGagal(hasil.galat);
      } catch (galat) {
        unstable_rethrow(galat); // redirect atau 404 dari penjaga harus tetap jalan
        setGagal("Percakapan tidak dapat dibuka. Coba lagi.");
      }
    });
  }

  if (daftar) {
    return (
      <>
        <KepalaHalaman judul="User chat" kembali={KEMBALI} />
        <Kabar ikon="eye">Hanya untuk dibaca. Pembukaan percakapan ini sudah tercatat di log audit.</Kabar>
        <IsiPercakapan daftar={daftar} />
      </>
    );
  }

  return (
    <>
      <KepalaHalaman judul="Open chat" kembali={KEMBALI} />
      {/* POST supaya alasan tidak masuk ke alamat halaman bila terkirim sebelum JavaScript siap. */}
      <form method="post" onSubmit={kirim} className={KELAS_FORMULIR}>
        <Kolom
          id="alasan"
          label="Alasan membuka percakapan"
          bantu="Alasan disimpan permanen di log audit. Jangan menulis data pribadi."
          galat={tanpaAlasan ? "Alasan wajib diisi" : undefined}
        >
          {(atribut) => <textarea {...atribut} ref={isian} name="alasan" rows={3} maxLength={maksAlasan} />}
        </Kolom>
        {gagal && (
          <Kabar ragam="merah" ikon="circle-alert" role="alert">
            {gagal}
          </Kabar>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <Tombol type="submit" ragam="utama" diFormulir menunggu={menunggu}>
            {menunggu ? "Opening…" : "Open chat"}
          </Tombol>
          <TautanTombol href={DAFTAR} ragam="polos" diFormulir>
            Cancel
          </TautanTombol>
        </div>
      </form>
    </>
  );
}

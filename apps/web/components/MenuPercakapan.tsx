"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { hapusPercakapanSaya } from "@/app/tanya/actions";
import Ikon from "@/components/Ikon";
import MenuOpsi from "@/components/MenuOpsi";
import { useAlamatTampil } from "@/components/PercakapanTampil";
import { AKIBAT_HAPUS } from "@/lib/asisten/pemberitahuan";
import { ALAMAT_TANYA } from "@/lib/menu";
import type { StatusForm } from "@/lib/status-form";

// Dimuat saat dibuka saja: dialog ini baru dibutuhkan ketika pengguna memilih menghapus.
const DialogKonfirmasi = dynamic(() => import("@/components/DialogKonfirmasi"));

interface MenuPercakapanProps {
  id: string;
  judul: string;
  className: string;
}

/** Titik tiga milik satu percakapan: menghapusnya dari daftar pemiliknya (F-43). */
export default function MenuPercakapan({ id, judul, className }: MenuPercakapanProps) {
  const [bertanya, setBertanya] = useState(false);
  const tampil = useAlamatTampil() === `/tanya/${id}`;

  async function hapus(): Promise<StatusForm> {
    const hasil = await hapusPercakapanSaya(id);
    if (hasil.pesan || !tampil) return hasil;
    // Yang dihapus sedang tampil. Dimuat penuh, karena percakapan baru sudah beralamat /tanya.
    window.location.assign(ALAMAT_TANYA);
    // Tidak pernah selesai: dialognya bertahan sampai halaman berganti. Tanpa ini, halaman percakapan yang baru
    // dihapus sempat tampil sebagai "tidak ditemukan".
    return new Promise(() => {});
  }

  return (
    <>
      <MenuOpsi milik={judul} className={className}>
        <button type="button" onClick={() => setBertanya(true)} data-bahaya>
          <Ikon nama="trash-2" />
          Delete chat
        </button>
      </MenuOpsi>
      {bertanya && (
        <DialogKonfirmasi
          judul="Delete chat?"
          keterangan={AKIBAT_HAPUS}
          labelTombol="Delete"
          labelProses="Deleting…"
          aksi={hapus}
          onTutup={() => setBertanya(false)}
        />
      )}
    </>
  );
}

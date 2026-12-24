"use client";

import { useState } from "react";
import { hapusPercakapanSaya } from "@/app/tanya/actions";
import DialogKonfirmasi from "@/components/DialogKonfirmasi";
import Ikon from "@/components/Ikon";
import Menu from "@/components/Menu";
import { useAlamatTampil } from "@/components/PercakapanTampil";
import { AKIBAT_HAPUS } from "@/lib/asisten/pemberitahuan";
import { ALAMAT_TANYA } from "@/lib/menu";
import type { StatusForm } from "@/lib/status-form";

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
      <Menu lang="en" aria-label={`Options for ${judul}`} className={className} pemicu={<Ikon nama="ellipsis" />}>
        <button type="button" onClick={() => setBertanya(true)} className="text-red-ink">
          <Ikon nama="trash-2" />
          Delete chat
        </button>
      </Menu>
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

"use client";

import { useState } from "react";
import { hapusPercakapanAdmin } from "@/app/admin/percakapan/actions";
import DialogKonfirmasi from "@/components/DialogKonfirmasi";
import Ikon from "@/components/Ikon";
import MenuOpsi from "@/components/MenuOpsi";
import Tautan from "@/components/Tautan";

/** Titik tiga di daftar User chats: membuka percakapan, atau menyembunyikannya dari semua Admin (F-47). */
export default function MenuPercakapanAdmin({ id, judul }: { id: string; judul: string }) {
  const [bertanya, setBertanya] = useState(false);

  return (
    <>
      <MenuOpsi milik={judul}>
        <Tautan href={`/admin/percakapan/${id}`}>
          <Ikon nama="eye" />
          Open chat
        </Tautan>
        <hr />
        <button type="button" onClick={() => setBertanya(true)} data-bahaya>
          <Ikon nama="eye-off" />
          Hide from Admins
        </button>
      </MenuOpsi>
      {bertanya && (
        <DialogKonfirmasi
          judul="Hide this chat from Admins?"
          keterangan="Semua Admin tidak dapat membukanya lagi. Pemiliknya tetap melihatnya."
          labelTombol="Hide chat"
          labelProses="Hiding…"
          aksi={() => hapusPercakapanAdmin(id)}
          onTutup={() => setBertanya(false)}
        />
      )}
    </>
  );
}

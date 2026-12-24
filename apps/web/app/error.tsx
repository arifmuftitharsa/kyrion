"use client"; // batas galat wajib Client Component

import { useEffect } from "react";
import Halaman from "@/components/Halaman";
import Ikon from "@/components/Ikon";
import Kosong from "@/components/Kosong";
import Tombol from "@/components/Tombol";

/** Kode pencocok log server; nilai lempar dari Client Component belum tentu Error. */
function kodeGalat(error: unknown): string | undefined {
  return error instanceof Error && "digest" in error && typeof error.digest === "string"
    ? error.digest
    : undefined;
}

// Menangkap galat semua halaman (mis. basis data tidak terjangkau).
// Pesan dan stack sengaja tidak ditampilkan; cukup digest untuk dicocokkan dengan log.
export default function Galat({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = kodeGalat(error);

  useEffect(() => {
    console.error("galat aplikasi", digest);
  }, [digest]);

  return (
    <Halaman>
      <div role="alert">
        <Kosong
          halaman
          ikon="circle-alert"
          judul="Data belum dapat dimuat"
          aksi={
            <Tombol ragam="utama" onClick={() => retry()}>
              <Ikon nama="refresh-cw" />
              Try again
            </Tombol>
          }
        >
          Coba lagi sebentar lagi.
          {digest && (
            <>
              {" "}
              Kalau masih gagal, sebutkan kode ini ke Admin:{" "}
              <span className="font-mono text-xs text-ink">{digest}</span>
            </>
          )}
        </Kosong>
      </div>
    </Halaman>
  );
}

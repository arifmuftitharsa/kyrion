"use client";

import { useEffect, useRef, useTransition, type SubmitEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Ikon from "@/components/Ikon";
import Kosong from "@/components/Kosong";
import TautanTombol from "@/components/TautanTombol";

/** Jeda sejak ketukan terakhir, supaya basis data tidak ditanya di setiap huruf. */
const JEDA_MS = 250;

interface PencarianRegulasiProps {
  /** Saringan yang tertulis di alamat halaman; string kosong berarti tidak menyaring. */
  cari: string;
  kategori: string;
  daftarKategori: { slug: string; name: string }[];
  jumlah: number;
  /** Baris regulasi yang cocok, sudah disaring server. */
  children: ReactNode;
}

function alamatSaringan(formulir: HTMLFormElement): string {
  const parameter = new URLSearchParams();
  for (const [nama, nilai] of new FormData(formulir)) {
    if (typeof nilai === "string" && nilai.trim()) parameter.set(nama, nilai);
  }
  return parameter.size > 0 ? `/?${parameter}` : "/";
}

/**
 * Kotak cari dan pilihan kategori. Saringannya disimpan di alamat halaman dan dikerjakan server, sehingga bisa
 * dibagikan, bertahan saat tombol Kembali ditekan, dan tetap jalan tanpa JavaScript sebagai formulir GET.
 */
export default function PencarianRegulasi({
  cari,
  kategori,
  daftarKategori,
  jumlah,
  children,
}: PencarianRegulasiProps) {
  const router = useRouter();
  const [menunggu, mulai] = useTransition();
  const formulir = useRef<HTMLFormElement>(null);
  const kotak = useRef<HTMLInputElement>(null);
  const pilihan = useRef<HTMLSelectElement>(null);
  const jeda = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Saringan juga bisa dihapus lewat tautan (Regulations di bilah sisi, Clear filters, tombol Kembali): isian
  // mengikuti alamat, kecuali kotak cari yang sedang diketik.
  useEffect(() => {
    if (menunggu) return;
    if (kotak.current !== document.activeElement) kotak.current!.value = cari;
    pilihan.current!.value = kategori;
  }, [cari, kategori, menunggu]);

  function saring() {
    clearTimeout(jeda.current);
    jeda.current = undefined;
    if (!formulir.current) return; // halaman sudah berganti sebelum jedanya habis
    const alamat = alamatSaringan(formulir.current);
    mulai(() => router.replace(alamat, { scroll: false }));
  }

  function saatDiketik() {
    clearTimeout(jeda.current);
    jeda.current = setTimeout(saring, JEDA_MS);
  }

  // Meninggalkan kotak cari tidak menunggu jeda; saringan yang menyusul akan membatalkan tautan yang baru diklik.
  function saatDitinggal() {
    if (jeda.current) saring();
  }

  function saatDikirim(e: SubmitEvent) {
    e.preventDefault();
    saring();
  }

  // Tautannya sendiri yang membuka daftar lengkap; di sini isian dikosongkan dan fokus kembali ke kotak cari.
  function kosongkan() {
    kotak.current!.value = "";
    pilihan.current!.value = "";
    kotak.current!.focus();
  }

  return (
    <>
      <form
        ref={formulir}
        role="search"
        action="/"
        autoComplete="off"
        onSubmit={saatDikirim}
        className="grid grid-cols-1 gap-2.5 @2xl/isi:grid-cols-[minmax(0,1fr)_15rem]"
      >
        <div className="relative">
          <button
            type="submit"
            aria-label="Search"
            lang="en"
            className="absolute inset-y-0 left-0 grid w-isian place-items-center rounded-lg text-ink-3 hover:text-ink"
          >
            {menunggu ? <span className="penunggu" /> : <Ikon nama="search" />}
          </button>
          <input
            ref={kotak}
            type="search"
            name="cari"
            aria-label="Cari nama regulasi"
            placeholder="Cari nama regulasi"
            enterKeyHint="search"
            spellCheck={false}
            defaultValue={cari}
            onChange={saatDiketik}
            onBlur={saatDitinggal}
            className="isian pl-isian"
          />
        </div>
        <select
          ref={pilihan}
          name="kategori"
          aria-label="Kategori"
          defaultValue={kategori}
          onChange={saring}
          className="isian"
        >
          <option value="">Semua kategori</option>
          {daftarKategori.map((k) => (
            <option key={k.slug} value={k.slug}>
              {k.name}
            </option>
          ))}
        </select>
      </form>

      <div>
        <p role="status" className="pb-2.5 text-sm text-ink-2">
          {jumlah} regulasi
        </p>
        {jumlah > 0 ? (
          <ul className="border-t border-line">{children}</ul>
        ) : (
          <Kosong
            ikon="text-search"
            judul="Tidak ada yang cocok"
            aksi={
              <TautanTombol href="/" replace scroll={false} onClick={kosongkan}>
                Clear filters
              </TautanTombol>
            }
          >
            Coba kata lain atau pilih semua kategori.
          </Kosong>
        )}
      </div>
    </>
  );
}

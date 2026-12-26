"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { unstable_rethrow } from "next/navigation";
import { tanya } from "@/app/tanya/actions";
import ContohPertanyaan from "@/components/ContohPertanyaan";
import JawabanAsisten from "@/components/JawabanAsisten";
import Kabar from "@/components/Kabar";
import KotakTanya from "@/components/KotakTanya";
import MenuPercakapan from "@/components/MenuPercakapan";
import { useTandaiPercakapan } from "@/components/PercakapanTampil";
import PesanPengguna from "@/components/PesanPengguna";
import SimbolKyrion from "@/components/SimbolKyrion";
import { CATATAN_PERCAKAPAN, CATATAN_PERCAKAPAN_BARU } from "@/lib/asisten/pemberitahuan";
import { gagalTanya, type HasilTanyaUi } from "@/lib/asisten/tanya";
import { mintaTanggalDitulis, petakanTombol } from "@/lib/asisten/tanya-balik";
import { todayInJakarta } from "@/lib/domain/tanggal";
import { layarSentuh } from "@/lib/layar";
import type { MasukanTanya } from "@/lib/skema";
import { KELAS_TOMBOL_IKON } from "@/lib/styles";

type Berhasil = Extract<HasilTanyaUi, { ok: true }>;
type Gagal = Extract<HasilTanyaUi, { ok: false }>;

interface Giliran {
  asal: MasukanTanya;
  /** Kosong selama jawabannya ditunggu. */
  hasil?: Berhasil;
}

/** Gangguan jaringan ke server web diperlakukan sama dengan asisten yang mati. */
async function kirimPertanyaan(masukan: MasukanTanya): Promise<HasilTanyaUi> {
  try {
    return await tanya(masukan);
  } catch (e) {
    unstable_rethrow(e); // redirect ke /masuk dari aksi harus tetap jalan
    return gagalTanya("asisten_tidak_tersedia");
  }
}

function KepalaObrolan({ judul, id }: { judul: string; id?: string }) {
  return (
    // Selama ada bilah atas (Kerangka), judul mengisi bagian tengahnya, jadi judulnya tetap satu di halaman ini.
    <header
      data-judul-obrolan
      className={
        "fixed inset-x-13.5 top-0 z-11 flex h-14 items-center justify-center bilah:sticky bilah:inset-x-auto " +
        "bilah:justify-between bilah:gap-2 bilah:border-b bilah:border-line bilah:bg-surface bilah:pr-4 bilah:pl-6"
      }
    >
      <h1 className="truncate font-medium">{judul}</h1>
      {id && <MenuPercakapan id={id} judul={judul} className={`${KELAS_TOMBOL_IKON} max-lg:hidden`} />}
    </header>
  );
}

function Sambutan() {
  return (
    <div className="my-auto grid justify-items-center gap-4 px-4 md:my-0 md:gap-7">
      <SimbolKyrion ukuran={44} />
      <h1
        className={
          "text-center text-2xl/tight font-medium tracking-[-0.025em] text-balance wrap-anywhere md:text-[1.75rem]/tight"
        }
      >
        Tanya aturan yang berlaku hari ini
      </h1>
    </div>
  );
}

function Menunggu() {
  return (
    <p className="flex items-center gap-4 text-ink-2">
      <SimbolKyrion ukuran={26} className="motion-safe:animate-simpul" />
      Mencari di regulasi yang berlaku…
    </p>
  );
}

function KabarGagal({ gagal: { kode, pesan } }: { gagal: Gagal }) {
  const batasLaju = kode === "batas_laju";
  return (
    <div className="pb-2.5">
      <Kabar ragam={batasLaju ? "kuning" : "merah"} ikon={batasLaju ? "clock" : "circle-alert"} role="alert">
        {pesan}
      </Kabar>
    </div>
  );
}

interface PilihanProps {
  giliran: Giliran & { hasil: Berhasil };
  onPilih: (masukan: MasukanTanya) => void;
  onTulisSendiri: () => void;
}

function Pilihan({ giliran: { asal, hasil }, onPilih, onTulisSendiri }: PilihanProps) {
  return (
    <div className="flex flex-wrap gap-2 max-[30rem]:grid">
      {petakanTombol(asal, hasil, todayInJakarta(new Date())).map(({ label, masukan }, i) => (
        <button
          key={i}
          type="button"
          onClick={() => (masukan ? onPilih(masukan) : onTulisSendiri())}
          className={
            "min-h-kontrol max-w-full rounded-[1.25rem] border border-line-2 px-3.5 py-1.75 text-left text-sm " +
            "font-medium transition-colors hover:bg-fill"
          }
        >
          {label}
        </button>
      ))}
    </div>
  );
}

interface TampilanGiliranProps extends Pick<PilihanProps, "onPilih"> {
  giliran: Giliran;
  /** Tanya balik hanya berlaku di giliran terakhir. */
  terakhir: boolean;
  onLengkapiTanggal: (pertanyaan: string) => void;
}

function TampilanGiliran({ giliran, terakhir, onPilih, onLengkapiTanggal }: TampilanGiliranProps) {
  const { asal, hasil } = giliran;
  return (
    <>
      <PesanPengguna isi={asal.pertanyaan} />
      {hasil ? (
        <JawabanAsisten
          status={hasil.status}
          jawaban={hasil.jawaban}
          sitasi={hasil.sitasi}
          tanggalAcuan={hasil.tanggal_acuan}
          regulasiBelumTersedia={hasil.regulasi_belum_tersedia}
          alasan={hasil.alasan}
        >
          {terakhir && hasil.pilihan.length > 0 && (
            <Pilihan
              giliran={{ asal, hasil }}
              onPilih={onPilih}
              onTulisSendiri={() => onLengkapiTanggal(asal.pertanyaan)}
            />
          )}
        </JawabanAsisten>
      ) : (
        <Menunggu />
      )}
    </>
  );
}

interface ObrolanProps {
  /** Ada bila membuka percakapan tersimpan. */
  tersimpan?: { id: string; judul: string };
  /** Pesan tersimpan yang dirender server. */
  riwayat?: ReactNode;
}

/** Layar percakapan: layar awal New chat, lalu pertanyaan dan jawaban dengan kotak tulis di bawah. */
export default function Obrolan({ tersimpan, riwayat }: ObrolanProps) {
  // Dibekukan saat mount: halaman ini dirender ulang server setiap jawaban datang, dan giliran barunya sudah ada
  // di state di bawah, jadi tanpa ini tampil dua kali.
  const [riwayatAwal] = useState(riwayat);
  const [giliran, setGiliran] = useState<Giliran[]>([]);
  const [gagal, setGagal] = useState<Gagal>();
  const [menunggu, mulai] = useTransition();
  const kotak = useRef<HTMLTextAreaElement>(null);
  const pesan = useRef<HTMLDivElement>(null);

  const pertama = giliran[0];
  const { id, judul } = tersimpan ?? { id: pertama?.hasil?.percakapanId, judul: pertama?.asal.pertanyaan };
  const terjawab = giliran.filter((g) => g.hasil).length;
  const adaYangDitunggu = terjawab < giliran.length;
  useTandaiPercakapan(id);

  useEffect(() => {
    if (adaYangDitunggu) window.scrollTo({ top: document.documentElement.scrollHeight });
  }, [adaYangDitunggu]);

  // Pertanyaan terakhir digulir ke atas supaya jawabannya dibaca dari awal; begitu juga saat percakapan lama dibuka.
  useEffect(() => {
    [...pesan.current!.querySelectorAll("[data-pertanyaan]")].at(-1)?.scrollIntoView();
  }, [terjawab]);

  function kirim(masukan: MasukanTanya) {
    if (menunggu) return; // tombolnya hanya aria-disabled, dan Enter tetap bisa ditekan
    const isian = kotak.current!;
    const dariKotak = isian.value.trim() === masukan.pertanyaan;
    if (dariKotak) isian.value = "";
    // Keyboard HP ditutup supaya jawabannya terlihat; di laptop bisa langsung mengetik lagi.
    if (layarSentuh()) isian.blur();
    else isian.focus();

    setGagal(undefined);
    setGiliran((lama) => [...lama, { asal: masukan }]);
    mulai(async () => {
      const hasil = await kirimPertanyaan(masukan);
      // Kembali ke kotak bila gagal, atau bila tanggalnya masih harus ditambahkan; yang sempat diketik tidak ditimpa.
      if (hasil.ok ? mintaTanggalDitulis(hasil) : dariKotak) {
        isian.value = [masukan.pertanyaan, isian.value].filter((teks) => teks.trim()).join("\n");
      }
      if (!hasil.ok) setGagal(hasil);
      const selesai = hasil.ok ? [{ asal: { ...masukan, percakapanId: hasil.percakapanId }, hasil }] : [];
      setGiliran((lama) => [...lama.slice(0, -1), ...selesai]);
    });
  }

  function lengkapiTanggal(pertanyaan: string) {
    const isian = kotak.current!;
    if (!isian.value.trim()) isian.value = pertanyaan;
    isian.focus();
  }

  return (
    <div
      className={`flex min-h-[calc(100dvh-3.5rem)] flex-col bilah:min-h-dvh ${
        judul ? "" : "gap-4 pt-6 pb-3 md:justify-center md:gap-7 md:pt-8 md:pb-[14vh]"
      }`}
    >
      {judul && <KepalaObrolan judul={judul} id={id} />}

      {/* Selalu terpasang, juga saat kosong: pembaca layar hanya membacakan perubahan di wadah yang sudah ada. */}
      <div
        ref={pesan}
        aria-live="polite"
        className={
          judul ? "mx-auto grid w-full max-w-188 flex-1 grid-cols-1 content-start gap-7 px-4 pt-7 pb-8" : "sr-only"
        }
      >
        {riwayatAwal}
        {giliran.map((g, i) => (
          <TampilanGiliran
            key={i}
            giliran={g}
            terakhir={i === giliran.length - 1}
            onPilih={kirim}
            onLengkapiTanggal={lengkapiTanggal}
          />
        ))}
      </div>

      {!judul && <Sambutan />}

      <div
        className={`mx-auto w-full max-w-188 px-4 ${
          judul ? "sticky bottom-0 z-5 bg-linear-to-t from-surface from-82% to-surface/0 pb-3" : "max-md:order-2"
        }`}
      >
        {gagal && <KabarGagal gagal={gagal} />}
        <KotakTanya
          ref={kotak}
          placeholder={judul ? "Tanya lagi" : "Tulis pertanyaan"}
          catatan={judul ? CATATAN_PERCAKAPAN : CATATAN_PERCAKAPAN_BARU}
          menunggu={menunggu}
          onKirim={(pertanyaan) => kirim({ pertanyaan, percakapanId: id })}
        />
      </div>

      {!judul && (
        <ContohPertanyaan
          onPilih={(pertanyaan) => kirim({ pertanyaan })}
          className="mx-auto w-full max-w-188 px-4 max-md:order-1"
        />
      )}
    </div>
  );
}

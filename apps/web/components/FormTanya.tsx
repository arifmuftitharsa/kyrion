"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { tanya } from "@/app/tanya/actions";
import JawabanAsisten from "@/components/JawabanAsisten";
import PesanPengguna from "@/components/PesanPengguna";
import { PEMBERITAHUAN_PERCAKAPAN } from "@/lib/asisten/pemberitahuan";
import type { HasilTanyaUi } from "@/lib/asisten/tanya";
import { petakanTombol } from "@/lib/asisten/tanya-balik";
import { todayInJakarta } from "@/lib/domain/tanggal";
import type { MasukanTanya } from "@/lib/skema";
import { focusRing } from "@/lib/styles";

interface FormTanyaProps {
  /** Ada bila melanjutkan percakapan tersimpan. */
  percakapanId?: string;
  /** Pesan tersimpan yang dirender server. */
  riwayat?: React.ReactNode;
}

interface Giliran {
  asal: MasukanTanya;
  hasil: Extract<HasilTanyaUi, { ok: true }>;
}

export default function FormTanya({ percakapanId, riwayat }: FormTanyaProps) {
  // Dibekukan saat mount: bila Next merender ulang halaman (mis. cookie sesi diperbarui di action),
  // giliran baru tidak tampil dua kali (sekali dari server, sekali dari state di bawah).
  const [riwayatAwal] = useState(riwayat);
  const [idPercakapan, setIdPercakapan] = useState(percakapanId);
  const [giliran, setGiliran] = useState<Giliran[]>([]);
  const [pertanyaan, setPertanyaan] = useState("");
  const [galat, setGalat] = useState("");
  const [pending, startTransition] = useTransition();
  const kotak = useRef<HTMLTextAreaElement>(null);

  function kirim(masukan: MasukanTanya) {
    setGalat("");
    startTransition(async () => {
      try {
        const hasil = await tanya(masukan);
        if (!hasil.ok) return setGalat(hasil.pesan);
        setIdPercakapan(hasil.percakapanId);
        setGiliran((lama) => [...lama, { asal: { ...masukan, percakapanId: hasil.percakapanId }, hasil }]);
        // Saat tanya balik teks dibiarkan, agar bisa disunting (mis. menambah tanggal).
        if (hasil.status !== "TANYA_BALIK") {
          setPertanyaan((teks) => (teks.trim() === masukan.pertanyaan ? "" : teks));
        }
      } catch (e) {
        unstable_rethrow(e); // redirect ke /masuk dari action harus tetap jalan
        setGalat("Asisten sedang tidak tersedia. Coba lagi nanti.");
      }
    });
  }

  function kirimKotak(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    kirim({ pertanyaan: pertanyaan.trim(), percakapanId: idPercakapan });
  }

  const terakhir = giliran.at(-1);
  const status = pending
    ? "Mengirim pertanyaan..."
    : galat || (terakhir?.hasil.status === "TANYA_BALIK" ? "Asisten meminta penjelasan. Pilih salah satu tombol." : terakhir ? "Jawaban diterima." : "");

  return (
    <div className="space-y-4">
      {riwayatAwal}
      {giliran.map(({ asal, hasil }, i) => (
        <div key={i} className="space-y-4">
          <PesanPengguna isi={asal.pertanyaan} />
          <JawabanAsisten
            status={hasil.status}
            jawaban={hasil.jawaban}
            sitasi={hasil.sitasi}
            tanggalAcuan={hasil.tanggal_acuan}
            regulasiBelumTersedia={hasil.regulasi_belum_tersedia}
            alasan={hasil.alasan}
          />
          {/* Tombol hanya untuk giliran terakhir: tanya balik lama sudah tidak berlaku. */}
          {i === giliran.length - 1 && hasil.pilihan.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {petakanTombol(asal, hasil, todayInJakarta(new Date())).map((tombol, n) => (
                <button
                  key={n}
                  type="button"
                  disabled={pending}
                  onClick={() => (tombol.masukan ? kirim(tombol.masukan) : kotak.current?.focus())}
                  className={`rounded border border-blue-700 px-4 py-2 text-blue-800 disabled:opacity-60 ${focusRing}`}
                >
                  {tombol.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}

      {!percakapanId && idPercakapan && (
        <p>
          <Link href={`/tanya/${idPercakapan}`} className={`rounded text-blue-800 underline underline-offset-4 ${focusRing}`}>
            Buka percakapan
          </Link>
        </p>
      )}

      <form onSubmit={kirimKotak} className="space-y-2">
        <label htmlFor="pertanyaan" className="block font-medium">Pertanyaan</label>
        <p id="contoh-pertanyaan" className="text-sm text-slate-700">Contoh: Berapa SKS maksimal kalau IPS 3,10?</p>
        <textarea
          ref={kotak}
          id="pertanyaan"
          rows={3}
          maxLength={1000}
          required
          value={pertanyaan}
          onChange={(e) => setPertanyaan(e.target.value)}
          aria-describedby="contoh-pertanyaan catatan-privasi status-tanya"
          className={`block w-full rounded border bg-white px-3 py-2 ${focusRing}`}
        />
        <p id="catatan-privasi" className="text-sm text-slate-700">
          Pertanyaan dan riwayat singkat percakapan dikirim ke layanan Gemini (versi tidak berbayar). Jangan mengetik
          data pribadi. {PEMBERITAHUAN_PERCAKAPAN}
        </p>
        <button type="submit" disabled={pending} className={`rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-60 ${focusRing}`}>
          {pending ? "Mengirim..." : "Kirim"}
        </button>
        <p id="status-tanya" role="status" aria-live="polite" className={galat ? "text-sm text-red-700" : "text-sm"}>
          {status}
        </p>
      </form>
    </div>
  );
}

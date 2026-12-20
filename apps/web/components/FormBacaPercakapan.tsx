"use client";

import { useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { bacaPercakapan, type PesanTersimpan } from "@/app/admin/percakapan/actions";
import JawabanAsisten from "@/components/JawabanAsisten";
import PesanPengguna from "@/components/PesanPengguna";
import { focusRing } from "@/lib/styles";

/** Isi percakapan baca saja; semua teks dirender sebagai teks biasa. */
export function IsiPercakapan({ daftar }: { daftar: PesanTersimpan[] }) {
  return (
    <div className="space-y-4">
      {daftar.map((p) =>
        p.role === "PENGGUNA" ? (
          <PesanPengguna key={p.id} isi={p.content} label="Pengguna" />
        ) : (
          <JawabanAsisten key={p.id} status={p.responseType} jawaban={p.content} sitasi={p.sitasi} />
        ),
      )}
    </div>
  );
}

export default function FormBacaPercakapan({ id, maksAlasan }: { id: string; maksAlasan: number }) {
  const [alasan, setAlasan] = useState("");
  const [daftar, setDaftar] = useState<PesanTersimpan[]>();
  const [galat, setGalat] = useState("");
  const [pending, startTransition] = useTransition();

  function kirim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setGalat("");
    startTransition(async () => {
      try {
        const hasil = await bacaPercakapan({ id, alasan });
        if (hasil.ok) setDaftar(hasil.daftar);
        else setGalat(hasil.galat);
      } catch (e) {
        unstable_rethrow(e); // redirect atau 404 dari penjaga harus tetap jalan
        setGalat("Percakapan tidak dapat dibuka. Coba lagi.");
      }
    });
  }

  if (daftar) return <IsiPercakapan daftar={daftar} />;

  return (
    <form onSubmit={kirim} className="space-y-2">
      <label htmlFor="alasan" className="block font-medium">Alasan membuka percakapan</label>
      <textarea
        id="alasan"
        rows={3}
        required
        maxLength={maksAlasan}
        value={alasan}
        onChange={(e) => setAlasan(e.target.value)}
        aria-describedby="catatan-alasan status-baca"
        className={`block w-full rounded border bg-white px-3 py-2 ${focusRing}`}
      />
      <p id="catatan-alasan" className="text-sm text-slate-700">
        Alasan disimpan permanen di log audit. Jangan menulis data pribadi.
      </p>
      <button type="submit" disabled={pending} className={`rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-60 ${focusRing}`}>
        {pending ? "Membuka..." : "Buka percakapan"}
      </button>
      <p id="status-baca" role="status" aria-live="polite" className="text-sm text-red-700">
        {galat}
      </p>
    </form>
  );
}

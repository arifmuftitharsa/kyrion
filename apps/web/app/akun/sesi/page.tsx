import type { Metadata } from "next";
import { cabutSesiSaya } from "@/app/akun/sesi/actions";
import { keluar } from "@/app/masuk/actions";
import FormKonfirmasi from "@/components/FormKonfirmasi";
import Halaman from "@/components/Halaman";
import Ikon from "@/components/Ikon";
import KepalaHalaman from "@/components/KepalaHalaman";
import Tombol from "@/components/Tombol";
import Waktu from "@/components/Waktu";
import { petakanSesi } from "@/lib/api/sesi";
import { daftarSesiAktif } from "@/lib/data/sesi";
import { formatWaktu } from "@/lib/format";
import { wajibMasuk } from "@/lib/sesi";

export const metadata: Metadata = { title: "Active sessions | Kyrion" };

export default async function HalamanSesi() {
  const sesi = await wajibMasuk();
  const daftar = (await daftarSesiAktif(sesi.userId, new Date())).map((b) =>
    petakanSesi(b, sesi.sesiId),
  );

  return (
    <Halaman>
      <KepalaHalaman judul="Active sessions">
        Perangkat atau peramban yang sedang masuk dengan akun Anda. Cabut sesi yang tidak Anda kenal. Waktu dalam WIB.
      </KepalaHalaman>
      <ul className="border-t border-line">
        {daftar.map((s) => (
          <li key={s.id} className="flex items-center gap-3.5 border-b border-line py-4">
            <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-fill text-ink-2 md:grid">
              <Ikon nama="monitor-smartphone" ukuran={20} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2">
                <h2 className="font-semibold">
                  Masuk <Waktu iso={s.createdAt} />
                </h2>
                {s.current && (
                  <span className="rounded-md bg-fill px-1.75 py-0.75 text-xs font-medium text-ink-2">Sesi ini</span>
                )}
              </div>
              <p className="text-sm text-ink-2">
                Berlaku sampai <Waktu iso={s.expiresAt} />
              </p>
            </div>
            {s.current ? (
              <form action={keluar}>
                <Tombol type="submit">Sign out</Tombol>
              </form>
            ) : (
              <FormKonfirmasi
                aksi={cabutSesiSaya.bind(null, s.id)}
                labelTombol="End session"
                labelProses="Ending…"
                namaAkses={`End session ${formatWaktu(s.createdAt)}`}
                ragam="garis"
              />
            )}
          </li>
        ))}
      </ul>
    </Halaman>
  );
}

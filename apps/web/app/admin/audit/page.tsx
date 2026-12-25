import { Suspense } from "react";
import type { Metadata } from "next";
import Halaman from "@/components/Halaman";
import Ikon from "@/components/Ikon";
import KepalaHalaman from "@/components/KepalaHalaman";
import Kosong from "@/components/Kosong";
import Rincian, { type BarisRincian } from "@/components/Rincian";
import { daftarAudit } from "@/lib/data/audit";
import { kelompokHari, uraikanAudit } from "@/lib/domain/audit";
import { formatJam } from "@/lib/format";
import { getPrisma } from "@/lib/prisma";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Audit log | Kyrion" };

type Entri = Awaited<ReturnType<typeof daftarAudit>>[number];

/** "2026-12-20 03:00:00 UTC", sama seperti di basis data. */
const waktuUtc = (waktu: Date) => `${waktu.toISOString().slice(0, 19).replace("T", " ")} UTC`;

const rincianEntri = ({ actor, action, objectType, objectId, createdAt }: Entri): BarisRincian[] => {
  const baris: BarisRincian[] = [
    ["Kode aksi", action],
    ["Jenis objek", objectType],
    ["ID objek", objectId],
    ["Waktu UTC", waktuUtc(createdAt)],
  ];
  return actor ? [["Pelaku", actor.email], ...baris] : baris;
};

export default async function HalamanAudit() {
  await wajibAdmin();

  return (
    <Halaman>
      <KepalaHalaman judul="Audit log">
        Paling banyak 200 entri terbaru, hanya untuk dibaca. Waktu dalam WIB.
      </KepalaHalaman>

      <Suspense
        fallback={
          <p role="status" className="text-sm text-ink-2">
            Memuat entri audit…
          </p>
        }
      >
        <DaftarAudit />
      </Suspense>
    </Halaman>
  );
}

async function DaftarAudit() {
  const daftar = await daftarAudit(getPrisma());

  if (daftar.length === 0) {
    return (
      <Kosong ikon="scroll-text" judul="Belum ada entri">
        Aksi penting Admin akan tercatat di sini.
      </Kosong>
    );
  }

  return kelompokHari(daftar, new Date()).map(([hari, isi]) => (
    <section key={hari}>
      <h2 className="pb-2.5 text-sm font-semibold">{hari}</h2>
      <ul className="border-t border-line">
        {isi.map((entri) => (
          <BarisAudit key={entri.id} entri={entri} />
        ))}
      </ul>
    </section>
  ));
}

function BarisAudit({ entri }: { entri: Entri }) {
  const { ikon, kalimat, keterangan } = uraikanAudit(entri);
  const waktu = entri.createdAt.toISOString();

  return (
    <li
      className={
        "grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-start gap-x-3.5 border-b border-line py-3.25 " +
        "md:grid-cols-[4rem_1.25rem_minmax(0,1fr)]"
      }
    >
      <time dateTime={waktu} className="order-1 text-sm/6 text-ink-2 tabular-nums md:order-none">
        {formatJam(waktu)}
      </time>
      <span className="pt-0.75 text-ink-2">
        <Ikon nama={ikon} />
      </span>
      <div className="grid grid-cols-1 gap-0.5 wrap-anywhere">
        <p>
          {/* Pelaku kosong hanya untuk aksi sistem (pengindeks). */}
          <strong className="font-semibold">{entri.actor?.email.split("@")[0] ?? "Sistem"}</strong> {kalimat}
        </p>
        {/* Teks bebas, bisa berisi alasan dari Admin: selalu teks biasa. */}
        {keterangan && (
          <p className="text-sm whitespace-pre-wrap text-ink-2 first-letter:uppercase">{keterangan}</p>
        )}
        <details className="group/rinci">
          <summary
            lang="en"
            className={
              "-my-1 flex min-h-kontrol w-fit cursor-pointer list-none items-center gap-1 rounded-md text-sm text-ink-2 " +
              "hover:text-ink [&::-webkit-details-marker]:hidden"
            }
          >
            <span className="transition-[rotate] group-open/rinci:rotate-90">
              <Ikon nama="chevron-right" ukuran={14} />
            </span>
            Details
          </summary>
          <div className="pt-1 pb-1.5">
            <Rincian data={rincianEntri(entri)} rapat />
          </div>
        </details>
      </div>
    </li>
  );
}

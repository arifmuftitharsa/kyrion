import Ikon from "@/components/Ikon";
import Kabar from "@/components/Kabar";
import Kolom from "@/components/Kolom";
import Tanggal from "@/components/Tanggal";
import Tombol from "@/components/Tombol";
import { getPublicVersionsForComparison } from "@/lib/data/changes";
import { perubahanAntaraVersi, type GalatBanding, type HasilBanding } from "@/lib/domain/banding";
import { skemaBanding } from "@/lib/skema";
import { SUMBER_PERUBAHAN_LABEL, VERSION_STATUS_LABEL, type Version } from "@/lib/types";

const PESAN_GALAT: Record<GalatBanding, string> = {
  VERSI_SAMA: "Pilih dua versi yang berbeda untuk dibandingkan.",
  // Sengaja tanpa kata "disahkan": Draf dan id asing mendapat pesan yang sama.
  TIDAK_DITEMUKAN: "Salah satu versi tidak ditemukan. Pilih dari daftar versi yang tersedia.",
};

interface BandingVersiProps {
  slug: string;
  /** Versi regulasi ini yang pernah disahkan (SAH/DIGANTIKAN), untuk pilihan formulir. */
  versions: Version[];
  /** Nilai mentah query string; undefined bila belum ada pencarian. */
  dari?: string | string[];
  ke?: string | string[];
}

/** Perbandingan perubahan antarversi (F-04): formulir GET, hasil dirender di server. */
export default async function BandingVersi({ slug, versions, dari, ke }: BandingVersiProps) {
  const sudahBanding = dari !== undefined || ke !== undefined;
  const masukan = skemaBanding.safeParse({ dari, ke });

  let galat: string | undefined;
  let hasil: Awaited<ReturnType<typeof bandingkan>> | undefined;
  if (sudahBanding) {
    if (!masukan.success) {
      galat = masukan.error.issues[0].message;
    } else {
      hasil = await bandingkan(slug, masukan.data.dari, masukan.data.ke);
      if (!hasil.ok) galat = PESAN_GALAT[hasil.galat];
    }
  }

  return (
    <section id="banding" aria-labelledby="banding-judul">
      <h2 id="banding-judul" className="text-lg/snug font-semibold tracking-tight">
        Bandingkan versi
      </h2>
      <p className="pt-1 pb-4 text-ink-2">Daftar perubahan dicatat manual oleh Admin.</p>
      <form
        method="get"
        action={`/regulasi/${slug}#banding`}
        className="grid grid-cols-1 items-end gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
      >
        <PilihanVersi id="dari" label="Versi lama" versions={versions} terpilih={masukan.data?.dari} />
        <PilihanVersi id="ke" label="Versi baru" versions={versions} terpilih={masukan.data?.ke} />
        <Tombol type="submit" diFormulir>
          Compare
        </Tombol>
      </form>

      <div className="mt-5 grid grid-cols-1 gap-4 empty:hidden">
        {galat && (
          <Kabar ragam="merah" ikon="circle-alert" role="alert">
            {galat}
          </Kabar>
        )}
        {hasil?.ok && hasil.ditukar && (
          <Kabar ikon="info" role="status">
            Urutan dibalik: ditampilkan dari versi lama ke versi baru.
          </Kabar>
        )}
        {hasil?.ok && <DaftarPerubahan kelompok={hasil.kelompok} />}
      </div>
    </section>
  );
}

interface PilihanVersiProps {
  id: "dari" | "ke";
  label: string;
  versions: Version[];
  terpilih: string | undefined;
}

function PilihanVersi({ id, label, versions, terpilih = "" }: PilihanVersiProps) {
  return (
    <Kolom id={id} label={label}>
      {(atribut) => (
        <select {...atribut} name={id} required defaultValue={terpilih}>
          <option value="">Pilih versi</option>
          {versions.map((v) => (
            <option key={v.id} value={v.id}>
              {v.versionNumber} ({VERSION_STATUS_LABEL[v.status]})
            </option>
          ))}
        </select>
      )}
    </Kolom>
  );
}

function DaftarPerubahan({ kelompok }: Pick<Extract<HasilBanding, { ok: true }>, "kelompok">) {
  if (kelompok.every((k) => k.perubahan.length === 0)) {
    return (
      <Kabar ikon="info" role="status">
        Tidak ada perubahan tercatat di antara kedua versi ini.
      </Kabar>
    );
  }

  return kelompok.map(({ versi, perubahan }) => (
    <div key={versi.id}>
      <h3 className="font-semibold">Versi {versi.versionNumber}</h3>
      <p className="text-sm text-ink-2">
        Mulai berlaku <Tanggal iso={versi.effectiveDate} />
      </p>
      {perubahan.length > 0 ? (
        <ul className="pt-1">
          {perubahan.map((p) => (
            <li key={p.id} className="flex gap-2.5 border-t border-line py-3 first:border-t-0">
              <span className="mt-0.75 text-ink-3">
                <Ikon nama="file-pen-line" />
              </span>
              <div className="min-w-0">
                <p>{p.description}</p>
                <p className="text-sm text-ink-2">
                  {SUMBER_PERUBAHAN_LABEL[p.source]}
                  {p.page !== null && `, hlm. ${p.page}`}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pt-2 text-ink-2">Tidak ada perubahan tercatat untuk versi ini.</p>
      )}
    </div>
  ));
}

async function bandingkan(slug: string, dari: string, ke: string) {
  return perubahanAntaraVersi(await getPublicVersionsForComparison(slug), dari, ke);
}

import KelompokPanel from "@/components/KelompokPanel";
import MenuPercakapan from "@/components/MenuPercakapan";
import TautanPanel from "@/components/TautanPanel";
import { kelompokWaktu } from "@/lib/domain/percakapan";

export interface PercakapanRingkas {
  id: string;
  title: string | null;
  updatedAt: Date;
}

/** Percakapan milik pengguna di panel menu, terbaru dulu dan dikelompokkan menurut waktu (F-43). */
export default function RiwayatPercakapan({ daftar }: { daftar: PercakapanRingkas[] }) {
  if (daftar.length === 0) {
    return (
      <KelompokPanel label="Chats">
        <li lang="id" className="px-2 py-1 text-sm text-ink-3">
          Belum ada percakapan
        </li>
      </KelompokPanel>
    );
  }

  return kelompokWaktu(daftar, new Date()).map(([label, isi]) => (
    <KelompokPanel key={label} label={label}>
      {isi.map(({ id, title }) => {
        const judul = title ?? "Tanpa judul";
        return (
          // Judulnya memberi tempat untuk titik tiga: saat disorot di laptop, selalu di layar sentuh.
          <li
            key={id}
            lang="id"
            className={
              "group relative hover:[&>a]:pr-9 focus-within:[&>a]:pr-9 [@media(hover:none)]:[&>a]:pr-12"
            }
          >
            <TautanPanel href={`/tanya/${id}`}>
              <span className="truncate">{judul}</span>
            </TautanPanel>
            <MenuPercakapan
              id={id}
              judul={judul}
              className={
                "absolute top-1/2 right-0.5 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-ink-2 " +
                "opacity-0 transition hover:bg-fill hover:text-ink group-focus-within:opacity-100 " +
                "group-hover:opacity-100 group-has-[:popover-open]:opacity-100 max-md:right-0 max-md:size-kontrol " +
                "pointer-coarse:right-0 pointer-coarse:size-kontrol [@media(hover:none)]:opacity-100"
              }
            />
          </li>
        );
      })}
    </KelompokPanel>
  ));
}

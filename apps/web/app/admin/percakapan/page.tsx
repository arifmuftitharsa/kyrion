import type { Metadata } from "next";
import Halaman from "@/components/Halaman";
import KepalaHalaman from "@/components/KepalaHalaman";
import Kosong from "@/components/Kosong";
import MenuPercakapanAdmin from "@/components/MenuPercakapanAdmin";
import Tabel, { Baris, Sel, SelAksi, SelNama } from "@/components/Tabel";
import TautanBaris from "@/components/TautanBaris";
import Waktu from "@/components/Waktu";
import { daftarPercakapanAdmin } from "@/lib/data/percakapan";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "User chats | Kyrion" };

export default async function HalamanPercakapanAdmin() {
  await wajibAdmin();
  const daftar = await daftarPercakapanAdmin();

  return (
    <Halaman>
      <KepalaHalaman judul="User chats">
        Membuka isi percakapan memerlukan alasan, dan alasannya dicatat di log audit.
      </KepalaHalaman>

      {daftar.length === 0 ? (
        <Kosong ikon="messages-square" judul="Belum ada percakapan">
          Percakapan muncul di sini setelah pengguna bertanya.
        </Kosong>
      ) : (
        <Tabel
          keterangan="Percakapan semua pengguna"
          kolom={["Judul", "Pemilik", "Terakhir"]}
          lebar="minmax(0,1.35fr) minmax(0,1fr) 8.5rem var(--spacing-kontrol)"
        >
          {daftar.map(({ id, title, owner, updatedAt, deletedByOwnerAt }) => {
            const judul = title ?? "Tanpa judul";
            const [nama, domain] = owner.email.split("@");
            return (
              <Baris key={id}>
                <SelNama>
                  <TautanBaris href={`/admin/percakapan/${id}`}>
                    <span className="block truncate">{judul}</span>
                  </TautanBaris>
                  {deletedByOwnerAt && (
                    <span className="mt-1 inline-block rounded-md bg-fill px-1.75 py-0.75 text-xs text-ink-2">
                      Dihapus pengguna
                    </span>
                  )}
                </SelNama>
                <Sel title={owner.email} className="max-w-full truncate">
                  {nama}
                  <span className="text-ink-2">@{domain}</span>
                </Sel>
                <Sel>
                  <Waktu iso={updatedAt.toISOString()} />
                </Sel>
                <SelAksi>
                  <MenuPercakapanAdmin id={id} judul={judul} />
                </SelAksi>
              </Baris>
            );
          })}
        </Tabel>
      )}
    </Halaman>
  );
}

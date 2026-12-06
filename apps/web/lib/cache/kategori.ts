import { revalidateTag } from "next/cache";

/** Tag cache untuk data kategori yang dibaca lewat unstable_cache. */
export const TAG_KATEGORI = "kategori";

/** Buang cache kategori sekarang juga; dipanggil setelah mutasi kategori berhasil. */
export function invalidasiKategori(): void {
  revalidateTag(TAG_KATEGORI, { expire: 0 });
}

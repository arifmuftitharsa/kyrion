"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

// Percakapan baru tetap beralamat /tanya supaya tombol Kembali tidak rusak. Bilah sisi mengetahui ID-nya dari
// konteks ini, bukan dari alamat.
const Konteks = createContext<{ id?: string; atur: (id?: string) => void }>({ atur: () => {} });

export function PenyediaPercakapan({ children }: { children: ReactNode }) {
  const [id, atur] = useState<string>();
  return <Konteks value={{ id, atur }}>{children}</Konteks>;
}

/** Dipakai layar percakapan: `id` dianggap sedang tampil sampai layar itu ditinggalkan. */
export function useTandaiPercakapan(id: string | undefined) {
  const { atur } = useContext(Konteks);
  useEffect(() => {
    atur(id);
    return () => atur(undefined);
  }, [id, atur]);
}

/** Alamat yang sedang tampil; percakapan baru dihitung sebagai /tanya/[id] begitu tersimpan. */
export function useAlamatTampil(): string {
  const { id } = useContext(Konteks);
  const jalur = usePathname();
  return jalur === "/tanya" && id ? `/tanya/${id}` : jalur;
}

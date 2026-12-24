import type { ReactNode } from "react";

/** Kolom isi halaman: satu lebar dan satu tepi kiri untuk semua halaman kecuali masuk dan percakapan. */
export default function Halaman({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-276 grid-cols-1 gap-5 px-4 pt-6 pb-16 md:gap-7 md:px-6 md:pt-10 lg:px-8">
      {children}
    </div>
  );
}

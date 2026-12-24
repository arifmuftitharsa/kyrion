import type { ReactNode } from "react";
import Ikon, { type NamaIkon } from "@/components/Ikon";

const RAGAM = {
  info: "bg-fill [&>svg]:text-ink-2",
  kuning: "bg-amber-soft text-amber-ink",
  merah: "bg-red-soft text-red-ink",
};

interface KabarProps {
  ragam?: keyof typeof RAGAM;
  ikon: NamaIkon;
  /** "alert" untuk penolakan yang harus segera dibacakan, "status" untuk keterangan; kosong bila sudah dibacakan. */
  role?: "alert" | "status";
  children: ReactNode;
}

/** Pemberitahuan pendek di dalam halaman. */
export default function Kabar({ ragam = "info", ikon, role, children }: KabarProps) {
  return (
    <div role={role} className={`flex gap-2.5 rounded-xl px-3.5 py-3 text-sm/normal [&>svg]:mt-px ${RAGAM[ragam]}`}>
      <Ikon nama={ikon} />
      <p className="min-w-0 wrap-anywhere">{children}</p>
    </div>
  );
}

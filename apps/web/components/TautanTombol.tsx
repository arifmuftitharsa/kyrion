import type { ComponentProps } from "react";
import Tautan from "@/components/Tautan";
import { kelasTombol, type RagamTombol } from "@/lib/styles";

interface TautanTombolProps extends ComponentProps<typeof Tautan> {
  ragam?: RagamTombol;
  /** Setinggi isian formulir, bukan setinggi menu. */
  diFormulir?: boolean;
}

/** Tautan yang tampil sebagai tombol. */
export default function TautanTombol({
  ragam = "garis",
  diFormulir = false,
  className = "",
  ...sisa
}: TautanTombolProps) {
  return <Tautan lang="en" {...sisa} className={`${kelasTombol(ragam, diFormulir)} ${className}`} />;
}

import type { ComponentProps } from "react";
import Tautan from "@/components/Tautan";
import { kelasTombol, type RagamTombol } from "@/lib/styles";

/** Tautan yang tampil sebagai tombol. */
export default function TautanTombol({
  ragam = "garis",
  className = "",
  ...sisa
}: ComponentProps<typeof Tautan> & { ragam?: RagamTombol }) {
  return <Tautan lang="en" {...sisa} className={`${kelasTombol(ragam)} ${className}`} />;
}

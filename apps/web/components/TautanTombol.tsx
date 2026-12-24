import type { ComponentProps } from "react";
import Link from "next/link";
import { kelasTombol, type RagamTombol } from "@/lib/styles";

/** Tautan yang tampil sebagai tombol. */
export default function TautanTombol({
  ragam = "garis",
  className = "",
  ...sisa
}: ComponentProps<typeof Link> & { ragam?: RagamTombol }) {
  return <Link lang="en" {...sisa} className={`${kelasTombol(ragam)} ${className}`} />;
}

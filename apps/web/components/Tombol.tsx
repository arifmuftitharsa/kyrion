import type { ComponentProps, MouseEvent } from "react";
import { kelasTombol, type RagamTombol } from "@/lib/styles";

interface TombolProps extends ComponentProps<"button"> {
  ragam?: RagamTombol;
  /** Setinggi isian formulir, bukan setinggi menu. */
  diFormulir?: boolean;
  /** Permintaan sedang berjalan: tombol tetap bisa difokus, tetapi kliknya diabaikan. */
  menunggu?: boolean;
}

const abaikan = (e: MouseEvent) => e.preventDefault();

export default function Tombol({
  ragam = "garis",
  diFormulir = false,
  menunggu = false,
  className = "",
  onClick,
  ...sisa
}: TombolProps) {
  return (
    <button
      type="button"
      lang="en"
      {...sisa}
      aria-disabled={menunggu || undefined}
      onClick={menunggu ? abaikan : onClick}
      className={`${kelasTombol(ragam, diFormulir)} ${className}`}
    />
  );
}

import type { ComponentProps } from "react";
import Tautan from "@/components/Tautan";

/** Tautan di dalam baris ber-KELAS_BARIS: bidang kliknya seluruh baris, dan cincin fokusnya di tepi baris itu. */
export default function TautanBaris(props: Omit<ComponentProps<typeof Tautan>, "className">) {
  return <Tautan {...props} data-baris="" className="outline-none after:absolute after:inset-0" />;
}

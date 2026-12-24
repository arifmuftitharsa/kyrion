import type { ComponentProps } from "react";
import Link from "next/link";

/**
 * Link tanpa pengambilan awal. Semua halaman dirender per permintaan dan tidak punya loading.tsx, jadi memintanya
 * lebih dulu tidak mempercepat klik, dan hanya menambah query untuk setiap tautan yang sedang terlihat.
 */
export default function Tautan(props: ComponentProps<typeof Link>) {
  return <Link {...props} prefetch={false} />;
}

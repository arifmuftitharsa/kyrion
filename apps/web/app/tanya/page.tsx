import type { Metadata } from "next";
import Obrolan from "@/components/Obrolan";
import { wajibMasuk } from "@/lib/sesi";

export const metadata: Metadata = { title: "New chat | Kyrion" };

export default async function HalamanTanya() {
  await wajibMasuk();
  return <Obrolan />;
}

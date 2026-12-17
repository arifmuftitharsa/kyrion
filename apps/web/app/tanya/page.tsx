import type { Metadata } from "next";
import FormTanya from "@/components/FormTanya";
import { wajibMasuk } from "@/lib/sesi";

export const metadata: Metadata = { title: "Tanya | Kyrion" };

export default async function HalamanTanya() {
  await wajibMasuk();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-3xl font-bold">Tanya Regulasi</h1>
      <FormTanya />
    </div>
  );
}

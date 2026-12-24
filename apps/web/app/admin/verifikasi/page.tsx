import type { Metadata } from "next";
import FormPeriksaBerkas from "@/components/FormPeriksaBerkas";
import Halaman from "@/components/Halaman";
import KepalaHalaman from "@/components/KepalaHalaman";
import { wajibAdmin } from "@/lib/sesi";

export const metadata: Metadata = { title: "Verify file | Kyrion" };

export default async function HalamanPeriksaBerkas() {
  await wajibAdmin();

  return (
    <Halaman>
      <KepalaHalaman judul="Verify file">
        Mencocokkan sebuah PDF dengan versi yang pernah disahkan. Yang diperiksa: sidik SHA-256, tag integritas, dan
        tanda tangan pengesahan.
      </KepalaHalaman>
      <FormPeriksaBerkas />
    </Halaman>
  );
}

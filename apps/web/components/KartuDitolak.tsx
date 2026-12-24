import type { ReactNode } from "react";
import Kabar from "@/components/Kabar";
import Kartu from "@/components/Kartu";
import Rincian, { type BarisRincian } from "@/components/Rincian";
import TautanTombol from "@/components/TautanTombol";

interface KartuDitolakProps {
  /** Yang tadinya akan diubah. */
  data: BarisRincian[];
  sebab: string;
  kembali: string;
  /** Tombol menuju langkah yang menghilangkan sebabnya. */
  perbaikan?: ReactNode;
}

/** Menggantikan formulir atau konfirmasi yang tidak boleh dijalankan. Server Action tetap menolak sendiri. */
export default function KartuDitolak({ data, sebab, kembali, perbaikan }: KartuDitolakProps) {
  return (
    <Kartu>
      <Rincian data={data} />
      <Kabar ragam="kuning" ikon="info" role="status">
        {sebab}
      </Kabar>
      <div className="flex flex-wrap items-center gap-2.5">
        {perbaikan}
        <TautanTombol href={kembali} ragam={perbaikan ? "polos" : "garis"} diFormulir>
          Go back
        </TautanTombol>
      </div>
    </Kartu>
  );
}

import type { AdminVersion } from "@/lib/data/versions";

const LABEL: Record<NonNullable<AdminVersion["indexJob"]>["status"], string> = {
  MENUNGGU: "menunggu",
  BERJALAN: "diproses",
  SELESAI: "selesai",
  GAGAL: "gagal",
};

/** Status versi di antrean indeks asisten (F-44). null: belum disahkan, jadi belum masuk antrean. */
export default function StatusIndeks({ indeks }: { indeks: AdminVersion["indexJob"] }) {
  if (!indeks) return null;
  // Alasannya kode dari pengindeks, misalnya "percobaan-habis".
  const alasan = indeks.failureReason ? `, ${indeks.failureReason.replaceAll("-", " ")}` : "";
  return (
    <span className={indeks.status === "GAGAL" ? "text-red-ink" : "text-ink-2"}>
      {`Indeks: ${LABEL[indeks.status]}${alasan}`}
    </span>
  );
}

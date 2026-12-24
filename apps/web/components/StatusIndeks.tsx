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
  const alasan = indeks.failureReason ? ` (${indeks.failureReason})` : "";
  return (
    <p className={`mt-1 text-xs ${indeks.status === "GAGAL" ? "text-red-800" : "text-slate-600"}`}>
      {`Indeks: ${LABEL[indeks.status]}${alasan}`}
    </p>
  );
}

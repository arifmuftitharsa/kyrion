import { notFound } from "next/navigation";
import { bacaVersi } from "@/app/admin/regulasi/[slug]/versi/baca-versi";
import { findChange } from "@/lib/data/changes";
import { skemaIdPerubahan } from "@/lib/skema";

/** Butir perubahan di alamat beserta versi dan regulasinya; 404 bila bukan milik versi itu. */
export async function bacaPerubahan(params: Promise<{ slug: string; versionId: string; changeId: string }>) {
  const { changeId } = await params;
  const { regulation, version } = await bacaVersi(params);
  if (!skemaIdPerubahan.safeParse(changeId).success) notFound();
  const change = await findChange(version.id, changeId);
  if (!change) notFound();
  return { regulation, version, change };
}

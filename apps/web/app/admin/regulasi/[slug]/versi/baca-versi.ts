import { notFound } from "next/navigation";
import { getAdminRegulationBySlug } from "@/lib/data/regulations";
import { findVersion } from "@/lib/data/versions";
import { skemaIdVersi } from "@/lib/skema";

/** Regulasi dan versi di alamat; 404 bila salah satunya tidak ada atau versinya milik regulasi lain. */
export async function bacaVersi(params: Promise<{ slug: string; versionId: string }>) {
  const { slug, versionId } = await params;
  const regulation = await getAdminRegulationBySlug(slug);
  if (!regulation || !skemaIdVersi.safeParse(versionId).success) notFound();
  const version = await findVersion(regulation.id, versionId);
  if (!version) notFound();
  return { regulation, version };
}

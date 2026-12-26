import { z } from "zod";

export type StatusForm = {
  galat?: Record<string, string[] | undefined>;
  pesan?: string;
  nilai?: Record<string, string>;
};

/** Status untuk isian yang ditolak skema: galat per field, dan isiannya dikembalikan supaya tidak hilang. */
export function tolakIsian(error: z.ZodError, nilai: Record<string, string>): StatusForm {
  return { galat: z.flattenError(error).fieldErrors, pesan: "Periksa kembali isian formulir.", nilai };
}

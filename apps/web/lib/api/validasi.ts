import type { z } from "zod";
import { susunGalatField } from "@/lib/api/daftar-regulasi";
import { buatMasalah } from "@/lib/api/masalah";

type HasilBacaJson = { ok: true; data: unknown } | { ok: false; res: Response };

/** data bertipe unknown: pemanggil tetap wajib memvalidasinya dengan skema. */
export async function bacaJson(request: Request): Promise<HasilBacaJson> {
  try {
    return { ok: true, data: await request.json() };
  } catch {
    const pesan = "Body harus JSON yang valid.";
    return {
      ok: false,
      res: buatMasalah("validation-error", request, {
        detail: pesan,
        errors: [{ field: "body", message: pesan }],
      }),
    };
  }
}

/** Respons 400 untuk parameter query yang ditolak skema. */
export function galatQuery(error: z.ZodError, request: Request): Response {
  return buatMasalah("validation-error", request, {
    detail: "Parameter query tidak valid.",
    errors: susunGalatField(error),
  });
}

/** Respons 422 untuk body yang berupa JSON sah tetapi ditolak skema. */
export function galatValidasi(error: z.ZodError, request: Request): Response {
  return buatMasalah("unprocessable-content", request, {
    detail: "Isi permintaan tidak lolos validasi.",
    errors: susunGalatField(error, "body"),
  });
}

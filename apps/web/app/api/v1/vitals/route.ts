import { z } from "zod";
import { buatMasalah } from "@/lib/api/masalah";
import { periksaOrigin } from "@/lib/api/origin";
import { galatValidasi } from "@/lib/api/validasi";

// Publik tanpa sesi: menerima Web Vitals dari browser dan menuliskannya ke log server (Modul 14).
// Origin, status galat, dan penolakan field asing sama dengan rute POST lain.

/** Satu metrik jauh di bawah ini. Pengirimnya anonim, jadi yang lebih panjang tidak diurai. */
const BATAS_KARAKTER = 2048;
const PESAN_BODY = `Body harus JSON yang valid, paling panjang ${BATAS_KARAKTER} karakter.`;

const skema = z.strictObject({
  name: z.enum(["TTFB", "FCP", "LCP", "CLS", "INP"]),
  value: z.number().nonnegative(),
  rating: z.enum(["good", "needs-improvement", "poor"]),
  id: z.string().max(100),
  halaman: z.string().startsWith("/").max(200),
});

function uraikan(teks: string): unknown {
  if (teks.length > BATAS_KARAKTER) return undefined;
  try {
    return JSON.parse(teks);
  } catch {
    return undefined;
  }
}

export async function POST(request: Request): Promise<Response> {
  const ditolak = periksaOrigin(request);
  if (ditolak) return ditolak;

  const isi = uraikan(await request.text());
  if (isi === undefined) {
    return buatMasalah("validation-error", request, {
      detail: PESAN_BODY,
      errors: [{ field: "body", message: PESAN_BODY }],
    });
  }
  const hasil = skema.safeParse(isi);
  if (!hasil.success) return galatValidasi(hasil.error, request);

  console.log(JSON.stringify({ jenis: "web-vital", waktu: new Date().toISOString(), ...hasil.data }));
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

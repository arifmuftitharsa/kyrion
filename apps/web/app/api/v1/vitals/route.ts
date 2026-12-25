import { z } from "zod";
import { susunGalatField } from "@/lib/api/daftar-regulasi";
import { buatMasalah } from "@/lib/api/masalah";
import { periksaOrigin } from "@/lib/api/origin";

// Publik tanpa sesi: menerima Web Vitals dari browser dan menuliskannya ke log server (Modul 14).
// Yang dicatat hanya kolom dalam skema; Origin diperiksa seperti rute POST lain.

/** Satu metrik jauh di bawah ini; batasnya mencegah log dibanjiri isi panjang. */
const BATAS_KARAKTER = 2048;

const skema = z.object({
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

  const hasil = skema.safeParse(uraikan(await request.text()));
  if (!hasil.success) {
    return buatMasalah("validation-error", request, {
      detail: "Metrik tidak valid.",
      errors: susunGalatField(hasil.error, "body"),
    });
  }

  console.log(JSON.stringify({ jenis: "web-vital", waktu: new Date().toISOString(), ...hasil.data }));
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

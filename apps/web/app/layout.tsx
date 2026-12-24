import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { unstable_rethrow } from "next/navigation";
import Kerangka from "@/components/Kerangka";
import { bacaSesi } from "@/lib/sesi";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Kyrion",
  description:
    "Daftar regulasi kampus dan riwayat versinya untuk sivitas akademika Universitas Pertamina.",
};

/**
 * Basis data mati: kerangka ditiadakan, bukan melempar. Galat di layout akar tidak ditangkap error.tsx,
 * sedangkan halaman membaca sesi yang sama dan melempar galat yang sama di tempat yang ditangkap.
 */
async function sesiKerangka() {
  try {
    return await bacaSesi();
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const sesi = await sesiKerangka();

  return (
    // lang="id" agar pembaca layar melafalkan teks dengan aturan Bahasa Indonesia; label Inggris diberi lang="en".
    <html lang="id" className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
      <body className="min-h-dvh bg-surface text-ink">
        {/* Skip link: pengguna keyboard bisa melompati menu langsung ke isi. */}
        <a
          href="#konten"
          className={
            "fixed -top-16 left-2 z-20 flex min-h-11 items-center rounded-lg bg-ink px-4 font-medium text-white " +
            "focus:top-2"
          }
        >
          Lewati ke isi
        </a>
        {sesi && <Kerangka email={sesi.email} role={sesi.role} />}
        <main id="konten" tabIndex={-1} className={`@container/isi outline-none ${sesi ? "lg:pl-66" : ""}`}>
          {children}
        </main>
      </body>
    </html>
  );
}

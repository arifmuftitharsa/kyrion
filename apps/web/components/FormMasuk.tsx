"use client";

import { useRef, useState, type SubmitEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import Kolom from "@/components/Kolom";
import Tombol from "@/components/Tombol";
import { KODE_GALAT } from "@/lib/auth/kode-galat";
import { PANJANG_OTP } from "@/lib/auth/panjang-otp";
import { emailKampusSah, normalkanEmail } from "@/lib/domain/akun-kampus";
import { PESAN_KODE_BARU, PESAN_KODE_TERKIRIM, petakanGalatMasuk, type GalatMasuk } from "@/lib/masuk/pesan";

// Dikirim dari peramban agar pembatas laju Better Auth berlaku. null = sukses.
async function kirim(jalur: string, isi: Record<string, string>): Promise<GalatMasuk | null> {
  try {
    const res = await fetch(`/api/auth/${jalur}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(isi),
    });
    if (res.ok) return null;
    const badan: unknown = await res.json().catch(() => null);
    const kode =
      typeof badan === "object" && badan !== null && "code" in badan && typeof badan.code === "string"
        ? badan.code
        : undefined;
    return { status: res.status, kode };
  } catch {
    return "jaringan";
  }
}

function Kepala({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-2">
      <h1 lang="en" className="text-2xl/tight font-semibold tracking-tight">
        {judul}
      </h1>
      <p className="text-pretty text-ink-2">{children}</p>
    </div>
  );
}

/** Dua langkah: meminta kode ke email kampus, lalu memasukkan kodenya. */
export default function FormMasuk() {
  const [langkah, setLangkah] = useState<"email" | "kode">("email");
  const [email, setEmail] = useState("");
  const [pesan, setPesan] = useState(PESAN_KODE_TERKIRIM);
  const [galat, setGalat] = useState("");
  const [proses, setProses] = useState<"kirim" | "masuk" | null>(null);
  const isian = useRef<HTMLInputElement>(null);

  /** Fokus pindah setelah keterangan di bawah isian berganti, supaya pembaca layar ikut membacakannya. */
  function tampilkan(ubah: () => void) {
    flushSync(() => {
      setProses(null);
      ubah();
    });
    isian.current?.focus();
  }

  async function mintaKode(alamat: string): Promise<boolean> {
    setGalat("");
    if (!emailKampusSah(alamat)) {
      tampilkan(() => setGalat(KODE_GALAT.EMAIL_BUKAN_KAMPUS.message));
      return false;
    }
    setProses("kirim");
    const hasil = await kirim("email-otp/send-verification-otp", { email: alamat, type: "sign-in" });
    if (hasil) tampilkan(() => setGalat(petakanGalatMasuk(hasil)));
    return !hasil;
  }

  async function kirimEmail(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const alamat = normalkanEmail(String(new FormData(e.currentTarget).get("email")));
    if (!(await mintaKode(alamat))) return;
    tampilkan(() => {
      setEmail(alamat);
      setPesan(PESAN_KODE_TERKIRIM);
      setLangkah("kode");
    });
  }

  async function kirimUlang() {
    if (!(await mintaKode(email))) return;
    isian.current!.value = "";
    tampilkan(() => setPesan(PESAN_KODE_BARU));
  }

  function gantiAlamat() {
    tampilkan(() => {
      setGalat("");
      setLangkah("email");
    });
  }

  async function kirimKode(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const otp = String(new FormData(e.currentTarget).get("kode")).trim();
    setGalat("");
    setProses("masuk");
    const hasil = await kirim("sign-in/email-otp", { email, otp });
    if (hasil) {
      tampilkan(() => setGalat(petakanGalatMasuk(hasil)));
      return;
    }
    // Tanpa tujuan dari URL: halaman server /masuk yang mengalihkan menurut peran.
    window.location.assign(new URL("/masuk", window.location.origin));
  }

  if (langkah === "email") {
    return (
      <div className="grid grid-cols-1 gap-7">
        <Kepala judul="Sign in">Kode masuk dikirim ke email kampus. Tidak perlu kata sandi.</Kepala>
        {/* POST supaya email tidak masuk ke alamat halaman bila terkirim sebelum JavaScript siap. */}
        <form method="post" onSubmit={kirimEmail} className="grid grid-cols-1 gap-4" noValidate>
          <Kolom
            id="email"
            label="Email kampus"
            bantu={!galat && "Untuk mahasiswa, dosen, dan staf kampus."}
            galat={galat}
          >
            {(atribut) => (
              <input
                {...atribut}
                ref={isian}
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                placeholder="nim@student.universitaspertamina.ac.id"
                defaultValue={email}
              />
            )}
          </Kolom>
          <Tombol type="submit" ragam="utama" diFormulir menunggu={proses !== null}>
            {proses ? "Sending…" : "Send code"}
          </Tombol>
        </form>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-7">
      <Kepala judul="Check your email">
        Masukkan kode untuk <strong className="font-semibold wrap-anywhere text-ink">{email}</strong>.{" "}
        <span className="whitespace-nowrap">Berlaku 5 menit.</span>
      </Kepala>
      <div className="grid grid-cols-1 gap-3">
        <form method="post" onSubmit={kirimKode} className="grid grid-cols-1 gap-4">
          <Kolom id="kode" label={`Kode ${PANJANG_OTP} digit`} bantu={!galat && pesan} galat={galat}>
            {(atribut) => (
              <input
                {...atribut}
                ref={isian}
                name="kode"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                spellCheck={false}
                pattern={`[0-9]{${PANJANG_OTP}}`}
                maxLength={PANJANG_OTP}
                required
                className={`${atribut.className} pl-[1.1em] text-center font-mono text-[1.375rem] tracking-[0.32em]`}
              />
            )}
          </Kolom>
          <Tombol type="submit" ragam="utama" diFormulir menunggu={proses !== null}>
            {proses === "masuk" ? "Checking…" : "Sign in"}
          </Tombol>
        </form>
        {/* Teksnya sejajar tepi formulir; latar sorotnya yang keluar. */}
        <div className="-mx-3.5 flex justify-between">
          <Tombol ragam="polos" menunggu={proses !== null} onClick={kirimUlang}>
            {proses === "kirim" ? "Sending…" : "Resend code"}
          </Tombol>
          <Tombol ragam="polos" menunggu={proses !== null} onClick={gantiAlamat}>
            Change email
          </Tombol>
        </div>
      </div>
    </div>
  );
}

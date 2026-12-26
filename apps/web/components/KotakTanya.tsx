import type { SubmitEvent, KeyboardEvent, Ref } from "react";
import Ikon from "@/components/Ikon";
import { layarSentuh } from "@/lib/layar";

interface KotakTanyaProps {
  ref: Ref<HTMLTextAreaElement>;
  placeholder: string;
  /** Pemberitahuan privasi di bawah kotak. */
  catatan: string;
  /** Jawaban sedang ditunggu: masih bisa mengetik, belum bisa mengirim. */
  menunggu: boolean;
  onKirim: (pertanyaan: string) => void;
}

/** Kotak tulis pertanyaan. Isinya tidak disimpan di state, jadi yang diketik sebelum JavaScript siap tidak hilang. */
export default function KotakTanya({ ref, placeholder, catatan, menunggu, onKirim }: KotakTanyaProps) {
  function kirim(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const pertanyaan = String(new FormData(e.currentTarget).get("pertanyaan")).trim();
    if (pertanyaan) onKirim(pertanyaan);
    else e.currentTarget.querySelector("textarea")?.focus();
  }

  /** Enter mengirim di laptop. Shift+Enter, dan Enter di keyboard layar, tetap membuat baris baru. */
  function saatDitekan(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || layarSentuh()) return;
    e.preventDefault();
    e.currentTarget.form?.requestSubmit();
  }

  return (
    <>
      <form
        // Metode "dialog" di luar <dialog> tidak berbuat apa-apa: ditekan sebelum JavaScript siap, halaman tidak
        // dimuat ulang dan pertanyaannya tetap di kotak.
        method="dialog"
        onSubmit={kirim}
        className={
          "grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 rounded-[1.625rem] border border-control bg-surface " +
          "p-2 pl-4.5 shadow-kotak outline-blue has-[textarea:focus]:outline-2 has-[textarea:focus]:-outline-offset-1 " +
          "max-md:p-1.25 max-md:pl-4.5 pointer-coarse:p-1.25 pointer-coarse:pl-4.5"
        }
      >
        <label htmlFor="pertanyaan" className="sr-only">
          Pertanyaan
        </label>
        <textarea
          ref={ref}
          id="pertanyaan"
          name="pertanyaan"
          rows={1}
          maxLength={1000}
          placeholder={placeholder}
          aria-describedby="catatan-privasi"
          onKeyDown={saatDitekan}
          className={
            "field-sizing-content max-h-48 min-h-kontrol w-full resize-none bg-transparent " +
            "py-[calc((var(--spacing-kontrol)-1.5rem)/2)] outline-none placeholder:text-ink-3 " +
            "not-supports-[field-sizing:content]:min-h-21"
          }
        />
        <button
          type="submit"
          lang="en"
          aria-label="Send"
          aria-disabled={menunggu || undefined}
          className={
            "grid size-kontrol place-items-center rounded-full bg-ink text-white transition-colors hover:bg-ink-hover " +
            "aria-disabled:cursor-progress"
          }
        >
          <Ikon nama="arrow-up" ukuran={20} />
        </button>
      </form>
      <p id="catatan-privasi" className="px-2 pt-2.5 text-center text-xs/[1.45] text-balance text-ink-2">
        {catatan}
      </p>
    </>
  );
}

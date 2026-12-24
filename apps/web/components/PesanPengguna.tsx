/** Satu pertanyaan. `data-pertanyaan` dipakai Obrolan untuk menggulir ke pertanyaan terakhir. */
export default function PesanPengguna({ isi, label = "Anda" }: { isi: string; label?: string }) {
  return (
    <p
      data-pertanyaan
      className={
        "ml-auto w-fit max-w-[min(85%,34rem)] rounded-[1.25rem_1.25rem_0.375rem_1.25rem] bg-fill px-4 py-2.5 " +
        "whitespace-pre-wrap wrap-anywhere"
      }
    >
      <span className="sr-only">{label}: </span>
      {isi}
    </p>
  );
}

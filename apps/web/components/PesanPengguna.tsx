interface PesanPenggunaProps {
  isi: string;
  /** Dibaca Admin, bukan penulisnya: rata kiri seperti jawaban asisten. */
  dibacaAdmin?: boolean;
}

/** Satu pertanyaan. `data-pertanyaan` dipakai Obrolan untuk menggulir ke pertanyaan terakhir. */
export default function PesanPengguna({ isi, dibacaAdmin = false }: PesanPenggunaProps) {
  return (
    <p
      data-pertanyaan
      className={
        "w-fit max-w-[min(85%,34rem)] bg-fill px-4 py-2.5 whitespace-pre-wrap wrap-anywhere " +
        (dibacaAdmin
          ? "rounded-[1.25rem_1.25rem_1.25rem_0.375rem]"
          : "ml-auto rounded-[1.25rem_1.25rem_0.375rem_1.25rem]")
      }
    >
      <span className="sr-only">{dibacaAdmin ? "Pengguna" : "Anda"}: </span>
      {isi}
    </p>
  );
}

import Ikon from "@/components/Ikon";

/** Galat di bawah isian. Pesan server ada yang tanpa titik, jadi titiknya dilengkapi di sini. */
export default function Galat({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="flex items-start gap-1.5 text-sm text-red-ink">
      <span className="mt-0.5">
        <Ikon nama="circle-alert" ukuran={16} />
      </span>
      {/[.!?]$/.test(children) ? children : `${children}.`}
    </p>
  );
}

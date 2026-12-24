import { useId, type ReactNode } from "react";

/** Satu kelompok di panel menu: label kecil di atas daftarnya. */
export default function KelompokPanel({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();

  return (
    <>
      <p id={id} className="mx-2 mt-5 mb-1 text-xs font-medium text-ink-3">
        {label}
      </p>
      <ul aria-labelledby={id}>{children}</ul>
    </>
  );
}

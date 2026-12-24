import type { ReactNode } from "react";
import Galat from "@/components/Galat";

/** Yang menghubungkan isian dengan label, petunjuk, dan galatnya. */
interface AtributIsian {
  id: string;
  className: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
}

interface KolomProps {
  id: string;
  label: string;
  bantu?: ReactNode;
  galat?: string;
  /** Menggambar isiannya (input, select, atau textarea) dengan atribut dari sini. */
  children: (atribut: AtributIsian) => ReactNode;
}

/** Satu isian formulir: label di atas, petunjuk dan galat di bawah. */
export default function Kolom({ id, label, bantu, galat, children }: KolomProps) {
  const idBantu = `${id}-bantu`;
  const idGalat = `${id}-galat`;

  return (
    <div className="grid grid-cols-1 gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children({
        id,
        className: "isian",
        "aria-invalid": galat ? true : undefined,
        "aria-describedby": [bantu && idBantu, galat && idGalat].filter(Boolean).join(" ") || undefined,
      })}
      {bantu && (
        <p id={idBantu} className="text-sm text-ink-2">
          {bantu}
        </p>
      )}
      {galat && <Galat id={idGalat}>{galat}</Galat>}
    </div>
  );
}

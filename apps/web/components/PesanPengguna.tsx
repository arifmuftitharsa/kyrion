export default function PesanPengguna({ isi, label = "Anda" }: { isi: string; label?: string }) {
  return (
    <div className="rounded-lg bg-blue-50 p-4">
      <p className="text-sm font-medium text-slate-600">{label}</p>
      <p className="whitespace-pre-wrap break-words">{isi}</p>
    </div>
  );
}

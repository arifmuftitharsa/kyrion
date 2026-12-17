export default function PesanPengguna({ isi }: { isi: string }) {
  return (
    <div className="rounded-lg bg-blue-50 p-4">
      <p className="text-sm font-medium text-slate-600">Anda</p>
      <p className="whitespace-pre-wrap break-words">{isi}</p>
    </div>
  );
}

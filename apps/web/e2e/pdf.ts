import { randomUUID } from "node:crypto";

export type BerkasUji = ReturnType<typeof buatPdf>;

/** Satu halaman berpenanda (F-35). Isinya unik per pemanggilan, jadi sidiknya tidak pernah sama. */
export function buatPdf(label: string) {
  const teks = `BT /F1 14 Tf 72 760 Td (DATA SINTETIS ${label} ${randomUUID()}) Tj ET`;
  const isi = `%PDF-1.4
1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj
2 0 obj <</Type /Pages /Kids [3 0 R] /Count 1>> endobj
3 0 obj <</Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R
  /Resources <</Font <</F1 <</Type /Font /Subtype /Type1 /BaseFont /Helvetica>>>>>>>> endobj
4 0 obj <</Length ${teks.length}>> stream
${teks}
endstream endobj
trailer <</Root 1 0 R>>
%%EOF
`;
  return { name: `${label}.pdf`, mimeType: "application/pdf", buffer: Buffer.from(isi) };
}

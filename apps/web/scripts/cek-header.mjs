// Memeriksa header keamanan respons (OWASP A02).
// Pakai: node apps/web/scripts/cek-header.mjs [url]   (server harus sedang berjalan)
// Keluar dengan kode 1 bila ada header wajib yang hilang atau ada header yang membocorkan teknologi.
const url = process.argv[2] ?? "http://localhost:3000/masuk";

const wajib = [
  "content-security-policy",
  "x-content-type-options",
  "referrer-policy",
  "permissions-policy",
];
const dilarang = ["x-powered-by"];

const res = await fetch(url, { redirect: "manual" });
console.log(`URL    : ${url}`);
console.log(`Status : ${res.status}`);

let masalah = 0;
for (const nama of wajib) {
  const nilai = res.headers.get(nama);
  if (nilai) {
    console.log(`ADA     ${nama}: ${nilai}`);
  } else {
    console.log(`HILANG  ${nama}`);
    masalah++;
  }
}
for (const nama of dilarang) {
  const nilai = res.headers.get(nama);
  if (nilai) {
    console.log(`BOCOR   ${nama}: ${nilai}`);
    masalah++;
  } else {
    console.log(`AMAN    ${nama} tidak dikirim`);
  }
}

console.log(masalah === 0 ? "HASIL: lolos" : `HASIL: ${masalah} masalah`);
process.exit(masalah === 0 ? 0 : 1);
import path from "node:path";

export type Akun = "admin" | "sivitasA" | "sivitasB";

/** Berkas sesi yang ditulis auth.setup.ts setelah login. */
export const berkasSesi = (akun: Akun) => path.join(__dirname, `../playwright/.auth/${akun}.json`);

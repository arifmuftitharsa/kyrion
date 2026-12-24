import { execFileSync } from "node:child_process";
import path from "node:path";

/** Melupakan pertanyaan yang sudah dikirim, supaya batas 3 per menit tidak terbawa ke uji berikutnya. */
export function kosongkanPercobaan() {
  execFileSync(process.execPath, [require.resolve("tsx/cli"), "e2e/hapus-percobaan.ts"], {
    cwd: path.join(__dirname, ".."),
    stdio: "inherit",
  });
}

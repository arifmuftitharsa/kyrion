import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { test as setup } from "@playwright/test";

// Percobaan ulang pasti gagal: baris kunci sudah ada di basis data, berkasnya sudah dihapus.
setup.describe.configure({ retries: 0 });

// Dibuat dengan perintah operator yang sama seperti di produksi.
setup("membuat kunci uji sekali pakai", () => {
  const berkasPrivat = process.env.KYRION_SIGNING_KEY_FILE!;
  const folder = path.dirname(berkasPrivat);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { mode: 0o700 });
  for (const perintah of [
    ["prisma/buat-kunci.ts"],
    ["prisma/kelola-kunci.ts", "buat", "--out", berkasPrivat],
  ]) {
    execFileSync(process.execPath, [require.resolve("tsx/cli"), ...perintah], {
      cwd: path.join(__dirname, ".."),
      stdio: "inherit",
    });
  }
});

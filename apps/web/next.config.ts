import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// 'unsafe-eval' hanya di pengembangan (React dan Turbopack memakainya untuk debugging). 'unsafe-inline' masih perlu
// karena CSP-nya statis; rancangan nonce dicatat sebagai risiko yang belum ditutup.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  /* config options here */
  poweredByHeader: false,
  // Modul 13: server mandiri berisi hanya berkas yang dibutuhkan runtime, sehingga image lebih kecil.
  output: "standalone",
  // Header keamanan dasar untuk semua rute (OWASP A02). Lapisan tambahan, bukan pengganti otorisasi.
  // CSP-nya statis: rancangan nonce untuk Next ditunda (docs/keamanan.md bagian 6).
  // HSTS dipasang Nginx, karena tidak boleh dikirim dari server HTTP lokal.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Content-Security-Policy", value: csp },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    // PDF maks. 10 MB (MAX_INPUT_BYTES) + overhead multipart; batas 10 MB yang
    // sebenarnya ditegakkan oleh validasiBerkasPdf di server.
    serverActions: { bodySizeLimit: "11mb" },
    // proxy.ts mencocokkan semua halaman kecuali /masuk, /api, dan aset, serta menyangga body request (bawaan 10 MB).
    proxyClientMaxBodySize: "11mb",
  },
};

export default nextConfig;

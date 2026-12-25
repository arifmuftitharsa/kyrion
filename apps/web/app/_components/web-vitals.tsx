"use client";

import { useReportWebVitals } from "next/web-vitals";

/** Lima metrik yang diterima server; FID sudah digantikan INP. */
const DILAPORKAN = new Set(["TTFB", "FCP", "LCP", "CLS", "INP"]);

// Fungsinya harus tetap sama antar-render, kalau tidak metrik terkirim berulang.
function kirim({ name, value, rating, id }: Parameters<Parameters<typeof useReportWebVitals>[0]>[0]) {
  if (!DILAPORKAN.has(name)) return;
  const body = JSON.stringify({ name, value, rating, id, halaman: window.location.pathname });
  navigator.sendBeacon("/api/v1/vitals", body);
}

/** Mengirim Web Vitals pengunjung ke log server; tidak menampilkan apa pun. */
export default function WebVitals() {
  useReportWebVitals(kirim);
  return null;
}

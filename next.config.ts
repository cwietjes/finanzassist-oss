import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: 'standalone',
  serverExternalPackages: ['pdf-parse', 'pdfjs-dist', '@napi-rs/canvas', 'heic-convert', 'heic-decode', 'libheif-js'],
  // pdfjs (in pdf-parse) braucht @napi-rs/canvas für DOMMatrix. Das wird zur Laufzeit dynamisch geladen
  // und deshalb vom Standalone-Build nicht automatisch mitkopiert. Gleiches gilt für den
  // pdfjs-Worker, ohne den die PDF-Texterkennung auf die (langsame) KI-Bilderkennung ausweicht.
  outputFileTracingIncludes: {
    '/**': ['./node_modules/@napi-rs/**/*', './node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'],
  },
  // Belegfotos über die Route app/api/uploads (mit Anmeldung) ausliefern. Dateien in public/, die nach
  // dem Start hinzukommen, liefert Next im Produktionsbetrieb nicht aus.
  async rewrites() {
    return {
      afterFiles: [{ source: '/uploads/:path*', destination: '/api/uploads/:path*' }],
    };
  },
};

export default nextConfig;

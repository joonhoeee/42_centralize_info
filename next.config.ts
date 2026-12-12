import type { NextConfig } from "next";

// The Chinese chess page runs Fairy-Stockfish on threads, which browsers only allow on a cross-origin isolated
// page. Only /xiangqi (and the engine's own files) get these headers; links into and out of it are full page
// loads, so other pages (with photos from intra) are never isolated.
const ISOLATED = [
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/xiangqi", headers: ISOLATED },
      { source: "/xiangqi/:path*", headers: ISOLATED },
      { source: "/fsf/:path*", headers: [...ISOLATED, { key: "Cross-Origin-Resource-Policy", value: "same-origin" }] },
    ];
  },
};

export default nextConfig;

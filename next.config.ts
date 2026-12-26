import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.CODEX_NEXT_DIST_DIR ? { distDir: process.env.CODEX_NEXT_DIST_DIR } : {}),
  serverExternalPackages: ["firebase-admin"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "purecuts.in",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "placehold.co",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;

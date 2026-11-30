import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Unsplash's CDN resizes images itself, and event photos come straight from
    // Supabase Storage, so we skip the Next.js image server (and its usage limits).
    loader: "custom",
    loaderFile: "./lib/image-loader.ts",
  },
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  // The old per-world routes now land on the single site.
  async redirects() {
    return ["/v5", "/v6", "/v7"].map((source) => ({ source, destination: "/", permanent: false }));
  },
};

export default nextConfig;

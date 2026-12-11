import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    if (process.env.TUTORAMA_STAGING !== "1") return [];

    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;

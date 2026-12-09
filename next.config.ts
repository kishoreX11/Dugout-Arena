import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.VERCEL ? undefined : "standalone",
  images: {
    qualities: [75, 95],
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  async rewrites() {
    if (process.env.VERCEL) return [];
    return [
      {
        source: "/:path*",
        has: [
          {
            type: "query",
            key: "XTransformPort",
            value: "(?<targetPort>.*)",
          },
        ],
        destination: "http://127.0.0.1::targetPort/:path*",
      },
    ];
  },
};

export default nextConfig;

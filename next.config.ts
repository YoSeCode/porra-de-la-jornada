import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      // Supabase Storage avatars
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      // football-data.org crests (we cache them in storage but fallback)
      {
        protocol: "https",
        hostname: "crests.football-data.org",
      },
    ],
    formats: ["image/avif", "image/webp"],
  },
  experimental: {
    // Server Actions are stable in Next 14
    serverComponentsExternalPackages: ["sharp"],
  },
  // Strict mode for React
  reactStrictMode: true,
  // Security headers
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options",        value: "DENY" },
          { key: "X-Content-Type-Options",  value: "nosniff" },
          { key: "Referrer-Policy",         value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy",      value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  // Redirect old paths if needed
  async redirects() {
    return [];
  },
};

export default nextConfig;

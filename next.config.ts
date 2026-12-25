import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", "@node-rs/argon2"],
  eslint: { ignoreDuringBuilds: true },
  typedRoutes: false,
  experimental: {},
};

export default nextConfig;

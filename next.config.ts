import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", "@node-rs/argon2"],
  typedRoutes: false,
  poweredByHeader: false,
  async redirects() {
    return [{ source: "/support", destination: "/help-center", permanent: true }];
  },
  async headers() {
    const headers = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
      { key: "Strict-Transport-Security", value: "max-age=31536000" },
    ];
    // /api/files sets its own stricter content policy
    return [
      { source: "/:path*", headers },
      { source: "/((?!api/files|files).*)", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" }] },
    ];
  },
};

export default nextConfig;

import { resolve } from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1"],
  // Use the TypeScript API: the CLI configuration parser fails on this toolchain.
  // Type checking remains enabled during every production build.
  experimental: { useTypeScriptCli: false },
  turbopack: { root: resolve(__dirname, "..") },
  outputFileTracingRoot: resolve(__dirname, ".."),
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default config;

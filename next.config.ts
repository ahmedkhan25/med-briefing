import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  outputFileTracingIncludes: {
    "/api/assistant/**": ["./agents/assistant/skills/**/*.md"],
  },
};

export default nextConfig;

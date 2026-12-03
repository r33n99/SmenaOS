import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  agentRules: false,
  logging: { serverFunctions: false },
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;

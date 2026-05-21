import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@auditlens/shared"],
  output: "standalone",
};

export default nextConfig;

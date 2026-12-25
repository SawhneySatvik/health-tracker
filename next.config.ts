import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@taal/sarvam-router"],
  poweredByHeader: false,
};

export default config;

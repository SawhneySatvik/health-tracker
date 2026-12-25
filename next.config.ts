import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@taal/sarvam-router", "@taal/cards", "@taal/body", "@taal/rules", "@taal/store"],
  poweredByHeader: false,
};

export default config;

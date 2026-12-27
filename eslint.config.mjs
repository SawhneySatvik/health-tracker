import next from "eslint-config-next/core-web-vitals";
import types from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", ".preview/**", ".vercel/**", "node_modules/**", "research/**", "brag-output*/**", "public/**", "next-env.d.ts", "tests/pictures/**"] },
  ...next, ...types,
  { rules: { "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }] } },
  { files: ["**/*.test.ts"], rules: { "@typescript-eslint/no-explicit-any": "off" } },
];
export default config;

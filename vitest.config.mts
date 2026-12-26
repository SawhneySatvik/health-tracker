import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  resolve: { alias: { "server-only": at("./packages/sarvam-router/test/empty.ts"), "@": at("./src") } },
  test: { include: ["packages/**/*.test.ts", "src/**/*.test.ts", "tests/*.test.ts"], /* The long ones take a second alone, and many when the computer is busy with something else. */ testTimeout: 30_000 },
});

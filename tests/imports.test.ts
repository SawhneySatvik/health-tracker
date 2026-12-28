import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ROUTES } from "@taal/sarvam-router";

const root = new URL("../", import.meta.url).pathname;
const files = (dir: string): string[] => readdirSync(root + dir, { withFileTypes: true, recursive: true })
  .filter((f) => f.isFile() && /\.(ts|tsx|mts|mjs)$/.test(f.name) && !f.parentPath.includes("node_modules"))
  .map((f) => `${f.parentPath}/${f.name}`.replace(root, ""));
const text = (f: string) => readFileSync(root + f, "utf8");
const imports = (f: string) => [...text(f).matchAll(/(?:from\s+|import\s*\(?\s*)["']([^"']+)["']/g)].map((m) => m[1]);
const packages = files("packages"), src = files("src");

/** What each package may use from the others. */
const MAY: Record<string, string[]> = { "sarvam-router": [], cards: [], sight: [], body: ["cards"], store: ["cards"], rules: ["cards", "store"] };

describe("who may use whom", () => {
  it("packages never reach into the app, and only into the packages they may", () => {
    const bad = packages.flatMap((f) => { const own = f.split("/")[1]; return imports(f).filter((i) => i.startsWith("@/") || i.includes("/src/") && !i.startsWith("../src/") || (i.startsWith("@taal/") && ![own, ...(MAY[own] ?? [])].includes(i.slice(6)))).map((i) => `${f} -> ${i}`); });
    expect(bad).toEqual([]);
  });
  it("body, cards, rules and sight never touch the network", () => {
    const bad = packages.filter((f) => /packages\/(body|cards|rules|sight)\/src/.test(f) && (/\b(fetch|XMLHttpRequest|WebSocket|EventSource)\b\s*\(/.test(text(f)) || imports(f).some((i) => /^(node:)?(https?|net)$/.test(i))));
    expect(bad).toEqual([]);
  });
  it("only the router knows a model's name", () => {
    const names = [...new Set(Object.values(ROUTES).flatMap((r) => r.steps.map((s) => s.model)))].filter((m) => m.length > 4);
    const bad = [...src, ...packages.filter((f) => !f.startsWith("packages/sarvam-router"))].filter((f) => names.some((n) => text(f).includes(n)));
    expect(bad).toEqual([]);
  });
  it("only the server uses the router, and only the server reads a key", () => {
    const browser = src.filter((f) => !f.startsWith("src/server/") && !f.startsWith("src/app/api/"));
    expect(browser.filter((f) => imports(f).some((i) => i.startsWith("@taal/sarvam-router")))).toEqual([]);
    expect(browser.filter((f) => /process\.env\.(?!NODE_ENV|NEXT_PUBLIC_)/.test(text(f)))).toEqual([]);
  });
  it("every server file is marked so it can't reach the browser", () => {
    expect(src.filter((f) => f.startsWith("src/server/") && !f.endsWith(".test.ts") && !/import "server-only"/.test(text(f)))).toEqual([]);
  });
});

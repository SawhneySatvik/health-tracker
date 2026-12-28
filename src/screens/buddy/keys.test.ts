import { beforeEach, describe, expect, it, vi } from "vitest";

const box = new Map<string, string>(); let shut = false;
const storage = { getItem: (k: string) => { if (shut) throw new Error("no"); return box.get(k) ?? null; }, setItem: (k: string, v: string) => { if (shut) throw new Error("no"); box.set(k, v); }, removeItem: (k: string) => void box.delete(k) };
beforeEach(() => { box.clear(); shut = false; vi.stubGlobal("localStorage", storage); vi.resetModules(); });
const load = () => import("./keys");

describe("what a friend's phone keeps", () => {
  it("the old message finds the key that took its place, also after a reload", async () => {
    const a = await load(); a.keep({ token: "link", on: false }); a.keep({ token: "link", on: false, next: "key" }); expect(a.keptFor("link")).toMatchObject({ next: "key" }); a.keep({ token: "key", on: true, from: "link" });
    vi.resetModules(); const b = await load(); expect(b.kept()).toEqual({ token: "key", on: true, from: "link" }); expect(b.keptFor("link")).toEqual(b.kept()); expect(b.keptFor("another")).toBeNull();
  });
  it("what an earlier Taal kept still opens", async () => { box.set("taal.with", JSON.stringify({ token: "link", on: true })); const { kept, keptFor } = await load(); expect(kept()).toEqual({ token: "link", on: true }); expect(keptFor("link")).toEqual(kept()); });
  it("another invitation doesn't lose the key of the first one, which is nowhere else", async () => {
    const { keep, kept, keptFor, drop } = await load(); keep({ token: "key", on: true, from: "link" }); keep({ token: "second", on: false }); expect(kept()!.token).toBe("second"); expect(keptFor("link")!.token).toBe("key"); keep({ token: "third", on: false }); expect(keptFor("second")).toBeNull();
    drop("third"); expect(kept()!.token).toBe("key"); drop("key"); expect(kept()).toBeNull(); expect(box.size).toBe(0);
  });
  it("a window that keeps nothing holds it until it closes", async () => { const { keep, kept, drop } = await load(); shut = true; keep({ token: "key", on: true, from: "link" }); expect(kept()!.token).toBe("key"); drop("key"); expect(kept()).toBeNull(); });
  it("a key is 32 bytes, in the shape our server takes, and never the same", async () => { const { newKey } = await load(), some = Array.from({ length: 50 }, newKey); for (const k of some) expect(k).toMatch(/^[\w-]{43}$/); expect(new Set(some).size).toBe(50); });
});

import { createHash } from "node:crypto";

/** Keys are hashes, so what a person said is not kept as a key. The oldest entries leave first. */
export class Cache {
  private m = new Map<string, { value: unknown; until: number }>();
  constructor(private now: () => number = Date.now, private max = 500) {}
  static key(task: string, input: unknown) {
    const h = createHash("sha256").update(task);
    const walk = (v: unknown): void => {
      if (v instanceof Uint8Array) h.update("b").update(v);
      else if (Array.isArray(v)) { h.update("["); v.forEach(walk); h.update("]"); }
      else if (v && typeof v === "object") { h.update("{"); for (const k of Object.keys(v).sort()) { h.update(JSON.stringify(k)); walk((v as Record<string, unknown>)[k]); } h.update("}"); }
      else h.update(JSON.stringify(v) ?? "u").update(",");
    };
    walk(input);
    return h.digest("hex");
  }
  get<T>(key: string): T | undefined {
    const e = this.m.get(key);
    if (!e || e.until < this.now()) { this.m.delete(key); return undefined; }
    this.m.delete(key); this.m.set(key, e);
    return e.value as T;
  }
  set(key: string, value: unknown, seconds: number) {
    this.m.set(key, { value, until: this.now() + seconds * 1000 });
    if (this.m.size > this.max) this.m.delete(this.m.keys().next().value!);
  }
}

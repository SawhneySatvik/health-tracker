import type { Product } from "./types.ts";

/** Stops asking a product that keeps failing, so one outage does not freeze the app. Then lets one call through to see. */
export class Breaker {
  private s = new Map<Product, { fails: number; openedAt: number | null; trying: boolean }>();
  constructor(private now: () => number = Date.now, private limit = 5, private restMs = 30_000) {}
  private of(p: Product) {
    let v = this.s.get(p);
    if (!v) this.s.set(p, (v = { fails: 0, openedAt: null, trying: false }));
    return v;
  }
  state(p: Product): "closed" | "open" { return this.of(p).openedAt === null ? "closed" : "open"; }
  allows(p: Product): boolean {
    const v = this.of(p);
    if (v.openedAt === null) return true;
    if (v.trying || this.now() - v.openedAt < this.restMs) return false;
    v.trying = true;
    return true;
  }
  success(p: Product) { Object.assign(this.of(p), { fails: 0, openedAt: null, trying: false }); }
  failure(p: Product) {
    const v = this.of(p);
    v.fails++;
    if (v.trying || v.fails >= this.limit) v.openedAt = this.now();
    v.trying = false;
  }
  /** The call ended without telling us whether the product is well. */
  unsure(p: Product) { this.of(p).trying = false; }
}

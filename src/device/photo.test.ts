import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { openStore } from "@taal/store";
import { afterEach, describe, expect, it, vi } from "vitest";
import { keepPlate, look, portion, type Item } from "./photo";

const roti: Item = { dish: "roti", how_much: "1 roti", grams: [34, 46], kcal: [90, 120], protein_g: [2.5, 3.5] };
/** A browser with just enough in it to make a photo small. */
const browser = (answer: () => Promise<Response>, online = true) => {
  const drawn: number[][] = [], sent = vi.fn<(url: string, o: { body: FormData }) => Promise<Response>>(answer);
  vi.stubGlobal("navigator", { onLine: online }); vi.stubGlobal("createImageBitmap", async () => ({ width: 4000, height: 3000, close: () => {} })); vi.stubGlobal("fetch", sent);
  vi.stubGlobal("document", { createElement: () => { const c = { width: 0, height: 0, getContext: () => ({ drawImage: (_: unknown, ...n: number[]) => drawn.push(n) }), toBlob: (ok: (b: Blob) => void) => ok(new Blob(["small"], { type: "image/jpeg" })) }; return c; } });
  return { drawn, sent };
};
afterEach(() => vi.unstubAllGlobals());
const line = (dish: string) => ({ kind: "meal", data: { slot: "lunch", items: [{ dish, how_much: "1 roti" }] }, happened_at: "2026-12-26T13:00:00.000+05:30", time: "now", sure: "guess", piece: dish });

describe("a photo of a plate", () => {
  it("is made small before it leaves, and comes back as guesses", async () => {
    const b = browser(async () => Response.json({ lines: [line("roti"), line("dal")], others: 1 })), seen = await look(new Blob(["the original, with a place in it"]));
    expect(b.drawn).toEqual([[0, 0, 1024, 768]]); expect(await (b.sent.mock.calls[0][1].body.get("photo") as Blob).text()).toBe("small");
    expect(seen).toMatchObject({ is: "seen", slot: "lunch", others: 1, items: [{ dish: "roti" }, { dish: "dal" }] });
  });
  it("says plainly when it couldn't look", async () => {
    const no = browser(async () => Response.json({}), false); expect(await look(new Blob())).toEqual({ is: "offline" }); expect(no.sent).not.toHaveBeenCalled();
    browser(async () => Response.json({ unread: true })); expect(await look(new Blob())).toEqual({ is: "unread" });
    browser(async () => Response.json({ error: "x", resting: "day" }, { status: 503 })); expect(await look(new Blob())).toEqual({ is: "resting" });
    browser(async () => Response.json({ error: "x" }, { status: 500 })); expect(await look(new Blob())).toEqual({ is: "lost" });
    browser(async () => Response.json({ lines: "?" })); expect(await look(new Blob())).toEqual({ is: "lost" });
  });
  it("works out the numbers again for more or less of a dish", () => {
    expect(portion(roti, 1)).toEqual(roti); expect(portion(roti, 3)).toEqual({ dish: "roti", how_much: "3 roti", grams: [102, 138], kcal: [270, 360], protein_g: [7.5, 10.5] });
    expect(portion({ dish: "pani_puri", how_much: "1 plate, 6 pieces" }, 0.5).how_much).toBe("0.5 plate"); expect(portion({ dish: "honey", how_much: "2 spoons" }, 0.5).how_much).toBe("1 spoons");
  });
  it("is written down as a photo they confirmed", async () => {
    const s = await openStore({ name: "p", engine: { indexedDB: new IDBFactory(), IDBKeyRange }, zone: () => "Asia/Kolkata", signal: { online: () => false, watch: () => () => {} } });
    const id = await keepPlate(s, "lunch", [portion(roti, 2)]); expect(s.all()).toMatchObject([{ id, kind: "meal", source: "photo", sure: "confirmed", data: { slot: "lunch", items: [{ dish: "roti", how_much: "2 roti" }] } }]); await s.close();
  });
});

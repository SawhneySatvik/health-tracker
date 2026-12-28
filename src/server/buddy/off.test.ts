import { afterEach, describe, expect, it, vi } from "vitest";

const SITE = "http://localhost:3000", CRON = "a-secret-for-the-daily-round";
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });
const post = (body: object) => new Request(`${SITE}/x`, { method: "POST", body: JSON.stringify(body), headers: { host: "localhost:3000", origin: SITE } }), get = () => new Request(`${SITE}/x`, { headers: { authorization: `Bearer ${CRON}` } });
/** Each route's status, with these switches and everything else set up. */
async function statuses(on: string[]) {
  vi.resetModules(); for (const s of ["BUDDY", "PUSH", "TOGETHER"]) vi.stubEnv(`NEXT_PUBLIC_TAAL_${s}`, on.includes(s) ? "on" : ""); for (const [k, v] of Object.entries({ SUPABASE_URL: "", SUPABASE_SECRET_KEY: "", CRON_SECRET: CRON })) vi.stubEnv(k, v);
  const asked = vi.fn(); vi.stubGlobal("fetch", asked);
  const [b, bw, p, pw, pd, t, tw] = await Promise.all([import("@/app/api/buddy/route.ts"), import("@/app/api/buddy/with/route.ts"), import("@/app/api/push/route.ts"), import("@/app/api/push/with/route.ts"), import("@/app/api/push/due/route.ts"), import("@/app/api/together/route.ts"), import("@/app/api/together/with/route.ts")]);
  const token = "x", all = { buddy: await b.GET(get()), tell: await b.POST(post({ do: "stop" })), with: await bw.POST(post({ do: "stop", token })), push: await p.GET(get()), switches: await p.POST(post({ do: "look" })), pushWith: await pw.POST(post({ do: "look", token })), due: await pd.GET(get()), together: await t.POST(post({ do: "here" })), togetherWith: await tw.POST(post({ do: "here", token })) };
  expect(asked).not.toHaveBeenCalled(); return Object.fromEntries(Object.entries(all).map(([k, r]) => [k, r.status]));
}

describe("with a switch off, its routes aren't there", () => {
  it("all of them off, as everybody has it at first", async () => { expect(new Set(Object.values(await statuses([])))).toEqual(new Set([404])); });
  it("each by itself", async () => {
    // 501: it is there, but this server has no database. 200: it says that there is no key.
    expect(await statuses(["BUDDY"])).toEqual({ buddy: 501, tell: 501, with: 501, push: 404, switches: 404, pushWith: 404, due: 404, together: 404, togetherWith: 404 });
    expect(await statuses(["PUSH"])).toEqual({ buddy: 404, tell: 404, with: 404, push: 200, switches: 501, pushWith: 404, due: 501, together: 404, togetherWith: 404 });
    expect(await statuses(["TOGETHER"])).toEqual({ buddy: 404, tell: 404, with: 404, push: 404, switches: 404, pushWith: 404, due: 404, together: 404, togetherWith: 404 });
    expect(await statuses(["BUDDY", "PUSH", "TOGETHER"])).toMatchObject({ pushWith: 501, together: 501, togetherWith: 501 });
  });
});

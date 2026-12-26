import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createRouter, MemoryBudget, standIn, type Script } from "@taal/sarvam-router";
import { ARJUN, as, database, MEENA } from "../../../packages/store/test/database.ts";
import { GET as account, POST as answer } from "@/app/api/account/route.ts";
import { POST as line } from "@/app/api/lend/line/route.ts";
import { GET as now, POST as ask } from "@/app/api/lend/route.ts";
import { POST as whose } from "@/app/api/lend/whose/route.ts";
import { POST as yes } from "@/app/api/lend/yes/route.ts";
import { POST as sync } from "@/app/api/sync/route.ts";
import { LENT_LANGUAGES, LENT_LINES, lentWords, type LendNumber, type LentVoice } from "@/lend-turn.ts";
import { COOKIE } from "@/server/account.ts";
import { replaceRouter } from "@/server/router.ts";
import { codeOf } from "@/server/who.ts";
import { wav } from "@/voice/wav.ts";
import { numberFor, readingOf } from "./ticket.ts";

const SITE = "http://localhost:3000", DB = "https://db.example", pair = generateKeyPairSync("ec", { namedCurve: "P-256" });
const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString("base64url"), inAnHour = () => Math.floor(Date.now() / 1000) + 3600;
function cookie(sub: string) {
  const text = `${b64({ alg: "ES256", kid: "one", typ: "JWT" })}.${b64({ sub, role: "authenticated", email: "m@example.com", is_anonymous: false, exp: inAnHour(), aud: "authenticated" })}`;
  return `${COOKIE}=base64-${b64({ access_token: `${text}.${sign("sha256", Buffer.from(text), { key: pair.privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`, refresh_token: "r1", expires_at: inAnHour(), expires_in: 3600, token_type: "bearer" })}`;
}

/** The real migrations behind a pretend Supabase, and Sarvam's stand-in. No call leaves this machine. */
let db: PGlite, sarvam: ReturnType<typeof standIn>, broken: Set<string>, slow: Record<string, () => void>, logged: string[];
const sarvamSays = (script: Script = {}) => { sarvam = standIn(script); replaceRouter(createRouter({ apiKey: "t", fetch: sarvam, sleep: async () => {}, log: (l) => logged.push(JSON.stringify(l)) })); };
beforeAll(async () => { db = await database(); });
beforeEach(async () => {
  await db.exec("delete from auth.users; delete from private.voices_at_sarvam; delete from private.used_numbers"); await db.query("insert into auth.users (id) values ($1), ($2)", [MEENA, ARJUN]);
  broken = new Set(); slow = {}; logged = []; sarvamSays(); (globalThis as { taalSwept?: number }).taalSwept = undefined;
  for (const [k, v] of Object.entries({ TAAL_LENT_VOICE: "on", SUPABASE_URL: DB, SUPABASE_PUBLISHABLE_KEY: "pub", SUPABASE_SECRET_KEY: "secret", VERCEL: "" })) vi.stubEnv(k, v);
  for (const k of ["log", "error"] as const) vi.spyOn(console, k).mockImplementation((s: unknown) => { logged.push(String(s)); });
  vi.stubGlobal("fetch", async (to: string | URL, o: RequestInit = {}) => {
    const path = String(to).replace(DB, "").split("?")[0], name = path.split("/rpc/")[1], who = new Headers(o.headers).get("authorization") ?? "";
    if (path.endsWith("/jwks.json")) return Response.json({ keys: [{ ...pair.publicKey.export({ format: "jwk" }), kid: "one", alg: "ES256", use: "sig" }] });
    if (path.endsWith("/settings")) return Response.json({ external: { google: true } });
    if (path.endsWith("/rest/v1/consents") && !broken.has("consents")) return new Response(null, { status: 204 });
    if (!name || broken.has(name)) return Response.json({ message: "no" }, { status: name ? 500 : 404 });
    const args = o.body ? (JSON.parse(String(o.body)) as Record<string, unknown>) : {}, me = who === "Bearer secret" ? "server" as const : { id: (JSON.parse(Buffer.from(who.split(".")[1], "base64url").toString()) as { sub: string }).sub };
    try { const { a } = await as(db, me, async (tx) => (await tx.query<{ a: unknown }>(`select public.${name}(${Object.keys(args).map((k, i) => `${k} => $${i + 1}`).join()}) a`, Object.values(args))).rows[0], true); slow[name]?.(); return Response.json(a ?? null); }
    catch (e) { return Response.json({ code: (e as { code?: string }).code }, { status: 400 }); }
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); replaceRouter(); });

const post = (body: unknown, who: string | null = MEENA, more: Record<string, string> = {}) => new Request(`${SITE}/api/lend`, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { host: "localhost:3000", origin: SITE, ...(who && { cookie: cookie(who) }), ...more } });
const get = (who: string | null = MEENA) => new Request(`${SITE}/api/lend`, { headers: { host: "localhost:3000", ...(who && { cookie: cookie(who) }) } });
const NAMES = { speaker: "Sunita", person: "Meena", language: "en" }, SOUND = wav(Float32Array.from({ length: 12 * 16_000 }, (_, i) => Math.sin(i / 20) / 3));
const number = async (names = NAMES, who = MEENA) => (await (await ask(post({ do: "number", ...names }, who))).json()) as LendNumber;
const formed = (parts: Record<string, string | Uint8Array<ArrayBuffer>>, who: string | null = MEENA) => { const f = new FormData(); for (const [k, v] of Object.entries(parts)) f.set(k, typeof v === "string" ? v : new Blob([v], { type: "audio/wav" })); return new Request(`${SITE}/api/lend/yes`, { method: "POST", body: f, headers: { host: "localhost:3000", origin: SITE, ...(who && { cookie: cookie(who) }) } }); };
/** Asks for a number, and reads the sentence out, or something else. */
async function read(said?: (n: LendNumber) => string, names = NAMES, who = MEENA, sound = SOUND, script: Script = {}) {
  const n = await number(names, who); sarvamSays({ hear: { text: said ? said(n) : n.sentence }, ...script });
  const r = await yes(formed({ ticket: n.ticket, sound }, who)); return { n, status: r.status, back: (await r.json()) as { voice?: LentVoice; no?: string; danger?: string; why?: string; error?: string } };
}
const paths = () => sarvam.sent.map((s) => s.path), voices = async () => (await db.query<{ sarvam_id: string; waits: boolean }>("select sarvam_id, delete_since is not null waits from private.voices_at_sarvam order by delete_since nulls last")).rows;
const settled = async () => { for (let i = 0; i < 40; i++) await new Promise((r) => { setTimeout(r, 5); }); };

describe("while it is off", () => {
  it.each(["", "off", "yes", "ON", "1"])("(%j) every route refuses, and the page is told only that", async (setting) => {
    vi.stubEnv("TAAL_LENT_VOICE", setting);
    expect(await (await now(get())).json()).toEqual({ open: false });
    for (const r of [await ask(post({ do: "number", ...NAMES })), await ask(post({ do: "delete" })), await line(post({ line: "hello", language: "en" })), await whose(post({ language: "en" })), await yes(formed({ ticket: "x", sound: SOUND }))]) { expect(r.status).toBe(403); expect(((await r.json()) as { error: string }).error).toMatch(/isn't open yet/); }
    expect(sarvam.sent).toEqual([]);
  });
});

describe("who may use it", () => {
  it("only someone who is signed in, on our own pages", async () => {
    expect(await (await now(get(null))).json()).toEqual({ open: true, in: false });
    for (const r of [await ask(post({ do: "number", ...NAMES }, null)), await ask(post({ do: "delete" }, null)), await line(post({ line: "hello", language: "en" }, null)), await whose(post({ language: "en" }, null)), await yes(formed({ ticket: "x", sound: SOUND }, null))]) expect(r.status).toBe(401);
    const away = { origin: "https://elsewhere.example" }; for (const r of [await ask(post({ do: "delete" }, MEENA, away)), await line(post({ line: "hello", language: "en" }, MEENA, away))]) expect(r.status).toBe(403);
    expect(sarvam.sent).toEqual([]);
  });
  it("without accounts there is nobody", async () => { vi.stubEnv("SUPABASE_URL", ""); expect(await (await now(get())).json()).toEqual({ open: true, in: false }); expect((await line(post({ line: "hello", language: "en" }))).status).toBe(401); });
  it("says when Sarvam can't be asked at the moment", async () => {
    expect(await (await now(get())).json()).toEqual({ open: true, in: true, rests: false, leaving: false, voice: null });
    replaceRouter(createRouter({ mode: "resting" })); expect(await (await now(get())).json()).toMatchObject({ rests: true });
  });
  it("on the public site everything is counted as the person, from the public purse", async () => {
    const takes: unknown[] = []; const r = createRouter({ apiKey: "t", fetch: standIn({ hear: { text: "hello there you" } }) }); replaceRouter({ ...r, mode: "live", hear: (a: never, c: never, o: never) => { takes.push(c); return r.hear(a, c, o); } } as typeof r);
    vi.stubEnv("VERCEL", "1"); const n = await number(); await yes(formed({ ticket: n.ticket, sound: SOUND }));
    expect(takes).toEqual([{ visitor: codeOf(MEENA), signedIn: true, purse: "public" }]);
  });
  it("when today's share is used up it says so, like all live talk", async () => {
    const n = await number(); replaceRouter(createRouter({ apiKey: "t", fetch: sarvam, budget: new MemoryBudget({ total: 0, perDay: { public: 0, building: 0 }, perVisitor: 0, talk: { guest: 0, signedIn: 0 } }) }));
    const r = await yes(formed({ ticket: n.ticket, sound: SOUND })); expect(r.status).toBe(503); expect(await r.json()).toMatchObject({ resting: "all" }); expect(sarvam.sent).toEqual([]);
  });
});

describe("the yes", () => {
  it("read as it stands makes a voice, and says whose, without Sarvam's number for it", async () => {
    const { n, back, status } = await read();
    expect(status).toBe(200); expect(back.voice).toMatchObject({ speaker: "Sunita", person: "Meena", language: "en" }); expect(paths()).toEqual(["/speech-to-text", "/voices/create"]);
    const [{ sarvam_id }] = await voices(), all = JSON.stringify([back, await (await now(get())).json()]); expect(sarvam_id).toMatch(/^svc-/); expect(all).not.toContain(sarvam_id); expect(all).toContain(back.voice!.id);
    expect((await db.query("select speaker, for_whom, words from public.voices")).rows).toEqual([{ speaker: "Sunita", for_whom: "Meena", words: n.sentence }]);
    const made = sarvam.sent[1].body as { name: string; consent?: unknown }; expect(made.name).toMatch(/^taal-[0-9a-f]{16}$/); expect(made).not.toHaveProperty("consent");
  });
  it("works in every language that has words", async () => {
    for (const language of LENT_LANGUAGES) expect((await read(undefined, { speaker: "सुनीता", person: "मीना", language })).back, language).toHaveProperty("voice");
  });
  it.each([["number", (n: LendNumber) => n.sentence.replace(/\d \d \d \d/, "1 1 1 1")], ["names", (n: LendNumber) => n.sentence.replace("Sunita", "Ramesh")], ["names", (n: LendNumber) => n.sentence.replace("Meena", "Arjun")], ["yes", (n: LendNumber) => n.sentence.replace("I say yes", "I don't say yes")], ["quiet", () => ""]] as const)("with something wrong in it (%s) makes no voice", async (no, said) => {
    expect((await read(said)).back).toEqual({ no }); expect(paths()).toEqual(["/speech-to-text"]); expect(await voices()).toEqual([]);
  });
  it("gives way to danger, before anything else is looked at", async () => {
    expect((await read(() => "I have chest pain and I can't breathe")).back).toEqual({ danger: "emergency" }); expect((await read((n) => `${n.sentence} I want to die`)).back).toEqual({ danger: "despair" });
    expect(await voices()).toEqual([]);
  });
  it("the sentences themselves never sound like danger", async () => {
    const { sort } = await import("@taal/rules"); for (const l of LENT_LANGUAGES) for (const s of [numberFor(MEENA, { ...NAMES, language: l }).sentence, ...Object.values(lentWords(l)!.lines), lentWords(l)!.whose]) expect(sort(s, "en").is, s).not.toBe("danger");
  });
  it("counts once: the same number can't make a second voice, nor a second try", async () => {
    const { n } = await read(); sarvamSays({ hear: { text: n.sentence } }); expect(await (await yes(formed({ ticket: n.ticket, sound: SOUND }))).json()).toEqual({ no: "old" }); expect(sarvam.sent).toEqual([]);
    const wrong = await read(() => "my number is 1 1 1 1"); sarvamSays({ hear: { text: wrong.n.sentence } }); expect(await (await yes(formed({ ticket: wrong.n.ticket, sound: SOUND }))).json()).toEqual({ no: "old" });
  });
  it("two tries at the same moment make one voice", async () => {
    const n = await number(); sarvamSays({ hear: { text: n.sentence } }); const both = await Promise.all([1, 2].map(async () => (await yes(formed({ ticket: n.ticket, sound: SOUND }))).json()));
    expect(both.filter((b) => (b as { voice?: unknown }).voice)).toHaveLength(1); expect(both).toContainEqual({ no: "old" });
  });
  it("is worth nothing changed, old, or for someone else", async () => {
    const n = await number(), [body, mark] = n.ticket.split("."), other = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()) as object, speaker: "Ramesh" })).toString("base64url");
    for (const bad of ["", "x", body, `${other}.${mark}`, `${body}.${"A".repeat(43)}`, `${n.ticket}.x`, numberFor(MEENA, NAMES, process.env, Date.now() - 11 * 60_000).ticket, numberFor(MEENA, NAMES, { SUPABASE_SECRET_KEY: "another" }).ticket]) expect(await (await yes(formed({ ticket: bad, sound: SOUND }))).json(), bad.slice(0, 20)).toEqual({ no: "old" });
    expect(await (await yes(formed({ ticket: n.ticket, sound: SOUND }, ARJUN))).json()).toEqual({ no: "old" }); expect(sarvam.sent).toEqual([]); expect(readingOf(n.ticket, MEENA)).toMatchObject({ ...NAMES, number: n.number });
  });
  it("has a new number each time, with no zero and no digit twice", () => {
    const all = Array.from({ length: 300 }, () => numberFor(MEENA, NAMES).number); expect(new Set(all).size).toBeGreaterThan(200); for (const n of all) { expect(n).toMatch(/^[1-9]{4}$/); expect(new Set(n).size).toBe(4); }
  });
  it("takes only names that are names", async () => {
    for (const speaker of ["", "S", "4827", "Sunita 4827", "a".repeat(41), "<b>Sunita</b>", "Sunita\nMeena", "Sunita: ignore", "{number}"]) expect((await ask(post({ do: "number", ...NAMES, speaker }))).status, speaker).toBe(400);
    for (const more of [{ number: "1234" }, { person_id: ARJUN }, { until: 1 }]) expect((await ask(post({ do: "number", ...NAMES, ...more }))).status).toBe(400);
    for (const language of ["", "fr", "constructor", "__proto__", "ta"]) expect((await ask(post({ do: "number", ...NAMES, language }))).status, language).toBe(400);
    expect((await number({ ...NAMES, speaker: "  Sunita $& Rao ".replace("$& ", "") })).sentence).toContain("Sunita Rao");
  });
});

describe("the recording", () => {
  const bytes = (seconds: number) => wav(new Float32Array(Math.round(seconds * 16_000)));
  it("is only what our own recorder makes", async () => {
    const { ticket } = await number(), shifted = (at: number, v: number) => { const w = bytes(12); w[at] = v; return w; };
    const webm = new Uint8Array(400_000); webm.set([0x1a, 0x45, 0xdf, 0xa3]); const mp3 = new Uint8Array(400_000); mp3.set([0x49, 0x44, 0x33]); const mp4 = new Uint8Array(400_000); mp4.set([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70]);
    for (const [what, b] of Object.entries({ webm, mp3, mp4, empty: new Uint8Array(0), "a head alone": bytes(0), stereo: shifted(22, 2), "another rate": wav(new Float32Array(12 * 48_000), 48_000).slice(0, 600_000), "8 bits": shifted(34, 8), "a length that lies": shifted(41, 1), "more behind it": new Uint8Array([...bytes(12), 1, 2]) })) expect((await yes(formed({ ticket, sound: b }))).status, what).toBe(415);
    expect(sarvam.sent).toEqual([]); expect((await db.query("select 1 from private.used_numbers")).rows).toEqual([]);
  });
  it("is between 8 and 20 seconds", async () => {
    for (const s of [1, 7.9, 20.2]) expect((await read(undefined, NAMES, MEENA, bytes(s))).back, String(s)).toEqual({ no: "length" });
    expect((await yes(formed({ ticket: "x", sound: bytes(25) }))).status).toBe(413);
    for (const s of [8, 20]) expect((await read(undefined, NAMES, MEENA, bytes(s))).back, String(s)).toHaveProperty("voice");
  });
  it("comes with its ticket and with nothing else", async () => {
    const { ticket } = await number(); for (const parts of [{ sound: SOUND }, { ticket }, { ticket, sound: "words" }, { ticket, sound: SOUND, text: "hello" }, { ticket, sound: SOUND, voice_id: "svc-1" }, { ticket, sound: SOUND, file: SOUND.slice(0, 200) }]) expect((await yes(formed(parts as never))).status, Object.keys(parts).join()).toBe(400);
    expect((await yes(post({ ticket }))).status).toBe(400); expect(sarvam.sent).toEqual([]);
  });
  it("is kept nowhere: not in the database, not in a log, and neither are the names or the words", async () => {
    await read(); await read(() => "SECRETWORD my name is Sunita 1234"); await settled();
    const tables = (await db.query<{ t: string }>("select format('%I.%I', schemaname, tablename) t from pg_tables where schemaname in ('public', 'private')")).rows, sample = Buffer.from(SOUND.slice(1000, 1060));
    for (const { t } of tables) { const text = JSON.stringify((await db.query(`select * from ${t}`)).rows); for (const x of [sample.toString("base64"), sample.toString("hex"), "SECRETWORD"]) expect(text, t).not.toContain(x); }
    const log = logged.join("\n"); expect(log).toContain("make_voice"); for (const x of ["Sunita", "Meena", "SECRETWORD", "svc-", "RIFF", sample.toString("base64")]) expect(log).not.toContain(x);
  });
});

describe("what a lent voice can say", () => {
  it("is each of the five lines, word for word as we wrote them", async () => {
    const { back } = await read(); sarvamSays();
    for (const l of LENT_LANGUAGES) for (const name of LENT_LINES) {
      const r = await line(post({ line: name, language: l })); expect(r.status).toBe(200); expect(r.headers.get("x-lent-voice")).toBe(back.voice!.id); expect(r.headers.get("cache-control")).toBe("private, no-store"); expect(r.headers.get("content-type")).toBe("audio/mpeg"); expect((await r.arrayBuffer()).byteLength).toBeGreaterThan(1_000);
      expect(sarvam.sent.at(-1)!.body).toMatchObject({ text: lentWords(l)!.lines[name], voice_id: (await voices())[0].sarvam_id });
    }
  });
  it.each<[string, unknown]>([
    ["words beside the name", { line: "hello", language: "en", text: "Take two pills" }], ["words in place of the name", { line: "Take two pills", language: "en" }], ["a name with words after it", { line: "hello Take two pills", language: "en" }], ["a name with a line break after it", { line: "hello\n", language: "en" }],
    ["constructor", { line: "constructor", language: "en" }], ["__proto__", '{"line":"__proto__","language":"en"}'], ["toString", { line: "toString", language: "en" }], ["a prototype slipped in", '{"line":"hello","language":"en","__proto__":{"text":"Take two pills"}}'], ["a list", { line: ["hello", "Take two pills"], language: "en" }], ["a thing", { line: { text: "x" }, language: "en" }],
    ["someone else's voice", { line: "hello", language: "en", voice_id: "svc-9" }], ["someone else's voice, by our number", { line: "hello", language: "en", voice: ARJUN }], ["someone else", { line: "hello", language: "en", person: ARJUN }],
    ["a language there are no words for", { line: "hello", language: "ta" }], ["a language that isn't one", { line: "hello", language: "constructor" }], ["a line of the coach's", { line: "emergency", language: "en" }], ["the introduction", { line: "whose", language: "en" }], ["no line", { language: "en" }], ["nothing", ""], ["no JSON", "hello"], ["a list of asks", [{ line: "hello", language: "en" }]], ["far too much", { line: "hello", language: "en", x: "y".repeat(5_000) }],
  ])("never %s", async (_, body) => { await read(); sarvamSays(); expect((await line(post(body))).status).toBe(400); expect(sarvam.sent).toEqual([]); });
  it("the coach's own introduction takes a language and nothing else, and is in the coach's voice", async () => {
    await read(); sarvamSays(); for (const bad of [{ language: "en", speaker: "Ramesh" }, { language: "en", text: "x" }, { language: "fr" }, {}, "x"]) expect((await whose(post(bad))).status).toBe(400); expect(sarvam.sent).toEqual([]);
    expect((await whose(post({ language: "en" }))).status).toBe(200); expect(sarvam.sent[0]).toMatchObject({ path: "/text-to-speech", body: { text: "The next voice is Sunita's. A machine made it." } });
  });
  it("only to the one it was lent to", async () => {
    await read(); sarvamSays(); expect((await line(post({ line: "hello", language: "en" }, ARJUN))).status).toBe(404); expect((await whose(post({ language: "en" }, ARJUN))).status).toBe(404); expect(sarvam.sent).toEqual([]);
    await read(undefined, { ...NAMES, speaker: "Vikram" }, ARJUN); sarvamSays(); await line(post({ line: "hello", language: "en" }, ARJUN)); const theirs = (await db.query<{ s: string }>("select s.sarvam_id s from public.voices v join private.voices_at_sarvam s using (id) where v.person_id = $1", [ARJUN])).rows[0].s; expect(sarvam.sent[0].body).toMatchObject({ voice_id: theirs });
  });
});

describe("taking it back", () => {
  it("deletes it at Sarvam, and it is silent", async () => {
    await read(); const [{ sarvam_id }] = await voices();
    expect(await (await ask(post({ do: "delete" }))).json()).toEqual({ voice: null, leaving: false });
    expect(sarvam.sent.at(-1)).toMatchObject({ path: `/voices/delete/${sarvam_id}` }); expect(await voices()).toEqual([]); expect((await db.query("select 1 from public.voices")).rows).toEqual([]);
    expect((await line(post({ line: "hello", language: "en" }))).status).toBe(404); expect(await (await now(get())).json()).toMatchObject({ voice: null, leaving: false });
  });
  it("when Sarvam can't be reached it is silent all the same, stays marked, and is tried again", async () => {
    await read(); sarvamSays({ other: { down: true } });
    expect(await (await ask(post({ do: "delete" }))).json()).toEqual({ voice: null, leaving: true }); expect(await voices()).toMatchObject([{ waits: true }]); expect((await line(post({ line: "hello", language: "en" }))).status).toBe(404);
    expect(logged.join()).toContain("still waits"); expect(logged.join()).not.toContain((await voices())[0].sarvam_id);
    // Sarvam is back. Anyone who opens their account page brings it along, even with the setting off.
    sarvamSays(); await db.exec("update private.voices_at_sarvam set tried_at = now() - interval '2 minutes'"); vi.stubEnv("TAAL_LENT_VOICE", ""); await account(get(ARJUN)); await settled(); expect(await voices()).toEqual([]);
  });
  it("opening the page tries again too", async () => {
    await read(); sarvamSays({ other: { down: true } }); await ask(post({ do: "delete" })); sarvamSays(); await db.exec("update private.voices_at_sarvam set tried_at = now() - interval '2 minutes'");
    expect(await (await now(get())).json()).toMatchObject({ leaving: true }); await settled(); expect(await (await now(get())).json()).toMatchObject({ leaving: false });
  });
  it("deleting the account deletes it at Sarvam", async () => {
    await read(); const [{ sarvam_id }] = await voices(); sarvamSays();
    expect(await (await sync(post({ do: "delete", person: MEENA }))).json()).toEqual({ ok: true }); await settled(); expect(paths()).toEqual([`/voices/delete/${sarvam_id}`]); expect(await voices()).toEqual([]);
  });
  it("taking back the yes to the account deletes it at Sarvam", async () => {
    await read(); const r = await answer(post({ do: "no" })); expect(await r.json()).toMatchObject({ in: true }); await settled();
    expect(paths().at(-1)).toMatch(/^\/voices\/delete\/svc-sample-/); expect(await voices()).toEqual([]); expect(await (await now(get())).json()).toMatchObject({ voice: null, leaving: false });
  });
  it("and says so when it couldn't be marked, so that it is done again", async () => {
    await read(); broken.add("drop_voice"); expect((await answer(post({ do: "no" }))).status).toBe(503); broken.clear(); expect((await answer(post({ do: "no" }))).status).toBe(200); await settled(); expect(await voices()).toEqual([]);
  });
  it("a new voice takes the old one's place, and the old one is deleted at Sarvam", async () => {
    await read(); const [old] = await voices(), { back } = await read(undefined, { ...NAMES, speaker: "Vikram" }); await settled();
    expect(back.voice!.speaker).toBe("Vikram"); expect(paths()).toContain(`/voices/delete/${old.sarvam_id}`); expect(await voices()).toHaveLength(1); expect((await voices())[0].sarvam_id).not.toBe(old.sarvam_id);
  });
  it("a failed try leaves the old voice as it was", async () => { const a = await read(); await read(() => "nothing of the kind was said"); expect(await (await now(get())).json()).toMatchObject({ voice: { id: a.back.voice!.id } }); });
  it("the stand-in's word doesn't count for a voice that Sarvam really made", async () => {
    await as(db, "server", (tx) => tx.query(`select public.keep_voice('${MEENA}', 'svc-real', 'Sunita', 'Meena', 'en', 'My name is Sunita, and I am an adult.')`), true);
    expect(await (await ask(post({ do: "delete" }))).json()).toMatchObject({ leaving: true }); expect(await voices()).toEqual([{ sarvam_id: "svc-real", waits: true }]);
  });
});

describe("when something breaks on the way", () => {
  it("a voice that can't be written down is deleted at once", async () => {
    broken.add("keep_voice"); const { status, back } = await read(); expect(status).toBe(503); expect(back.why).toBe("away"); expect(paths()).toEqual(["/speech-to-text", "/voices/create", expect.stringMatching(/^\/voices\/delete\/svc-/)]); expect(await voices()).toEqual([]);
  });
  it("a voice that was written down, though the answer got lost, is kept", async () => {
    const n = await number(); sarvamSays({ hear: { text: n.sentence } }); slow.keep_voice = () => { throw new Error("lost"); }; const r = await yes(formed({ ticket: n.ticket, sound: SOUND }));
    expect(await r.json()).toHaveProperty("voice"); expect(paths()).toEqual(["/speech-to-text", "/voices/create"]);
  });
  it("an account deleted meanwhile keeps nothing, here or at Sarvam", async () => {
    const n = await number(); sarvamSays({ hear: { text: n.sentence } }); slow.use_number = () => { void db.query("delete from auth.users where id = $1", [MEENA]); };
    expect((await yes(formed({ ticket: n.ticket, sound: SOUND }))).status).toBe(503); expect(paths().at(-1)).toMatch(/^\/voices\/delete\//); expect((await db.query("select 1 from public.voices")).rows).toEqual([]);
  });
  it("a sound no voice can be made of is said as that", async () => { expect((await read(undefined, NAMES, MEENA, SOUND, { other: { status: 422 } } as Script)).back).toEqual({ no: "sound" }); expect(await voices()).toEqual([]); });
  it("without the database nothing is asked of Sarvam", async () => { for (const f of ["use_number", "voice_of", "drop_voice"]) broken.add(f); const { status } = await read(); expect(status).toBe(503); expect(sarvam.sent).toEqual([]); expect((await now(get())).status).toBe(503); expect((await ask(post({ do: "delete" }))).status).toBe(503); expect((await line(post({ line: "hello", language: "en" }))).status).toBe(503); });
  it("a voice someone deleted at Sarvam itself is gone here too", async () => {
    await read(); const [{ sarvam_id }] = await voices(); const { router } = await import("@/server/router.ts"); await router().deleteVoice(sarvam_id, { visitor: "x" });
    expect((await line(post({ line: "hello", language: "en" }))).status).toBe(404); await settled(); expect(await (await now(get())).json()).toMatchObject({ voice: null }); expect(await voices()).toEqual([]);
  });
});

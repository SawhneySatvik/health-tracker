// The buddy, notifications and moving together, the whole way over HTTP, with no browser: a person, a buddy who has only the link, and a friend with an account of their own.
// It needs the app with the three switches on, and the stand-in of tests/base.mjs behind it. It plays the push service itself, on port 3398. Its first lines say how to start it.
//   node tests/buddy.mjs --url=http://127.0.0.1:3310 [--clock]
// --clock also moves the stand-in's clock on by some days, and puts it back. Not while somebody else is looking at pages with the same stand-in.
// With the switch `close` on it also goes through the four of today that somebody may show: each ticked, seen, taken back and wiped. --base= is the stand-in, to look inside. Without the switch that part is left out, and it says so.
// CRON_SECRET has to be the app's own, for the round. Without it, that part is left out, and it says so.
import { createDecipheriv, createECDH, hkdfSync, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";

const arg = (n, none) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? none, has = (n) => process.argv.includes(`--${n}`);
const AT = arg("url", "http://127.0.0.1:3310"), BASE = arg("base", "http://127.0.0.1:3399"), PUSH_AT = 3398, CRON = process.env.CRON_SECRET;
for (const u of [AT, BASE]) if (!["127.0.0.1", "localhost"].includes(new URL(u).hostname)) { console.error("This makes accounts and nudges. It only runs against this Mac."); process.exit(1); }
let good = 0; const bad = [], left = [];
const check = (what, ok, more) => { if (ok) good++; else { bad.push(what); console.error(`NOT  ${what}`, more === undefined ? "" : JSON.stringify(more).slice(0, 400)); } };
const part = (name) => console.log(name), wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Somebody with a browser of their own: its cookies, and what they ask. */
function browser(language = "en") {
  const jar = new Map();
  const ask = async (path, body) => {
    const r = await fetch(AT + path, { method: body ? "POST" : "GET", redirect: "manual", headers: { origin: AT, ...(body && { "content-type": "application/json" }), ...(jar.size && { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") }) }, ...(body && { body: JSON.stringify(body) }) });
    for (const c of r.headers.getSetCookie()) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(c); if (!v || /max-age=0/i.test(c)) jar.delete(k); else jar.set(k, v); }
    const text = await r.text(); let said = null; try { said = JSON.parse(text); } catch { /* not JSON */ }
    return { status: r.status, said, text, headers: r.headers };
  };
  return { ask, language, buddy: (b) => ask(`/api/buddy?language=${language}`, b), push: (b) => ask("/api/push", b), step: (s) => ask("/api/together", { do: s }) };
}
async function signedIn(language) {
  const b = browser(language), made = await b.ask("/api/account", { do: "new", email: `buddy-${randomUUID().slice(0, 8)}@example.com`, password: randomBytes(9).toString("base64url") });
  if (!made.said?.in) { console.error(`No account could be made (${made.status}). Is the stand-in behind this app?`); process.exit(1); }
  return b;
}
const whole = (r) => [r.status, r.text, r.headers.get("cache-control"), r.headers.get("set-cookie"), r.headers.get("content-type")].join(" | ");
/** The day it is for somebody, which turns at 4 in the morning, some days on. */
const dayIn = (zone, n = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(Date.now() - 4 * 3_600_000 + n * 86_400_000);
/** A place on earth where it is this hour right now, so that this runs at any time of the day. */
const where = (hour) => { let d = (hour - new Date().getUTCHours() + 24) % 24; if (d > 12) d -= 24; return d ? `Etc/GMT${d > 0 ? "-" : "+"}${Math.abs(d)}` : "Etc/UTC"; };
const DAY = where(12), NIGHT = where(23);

// ---- a pretend push service, and pretend phones
const came = new Map();
const service = createServer((req, res) => { const parts = []; req.on("data", (p) => parts.push(p)); req.on("end", () => { came.set(req.url, [...(came.get(req.url) ?? []), Buffer.concat(parts)]); res.writeHead(201).end(); }); });
await new Promise((ok, no) => service.once("error", no).listen(PUSH_AT, "127.0.0.1", ok)).catch(() => { console.error(`Port ${PUSH_AT} is taken.`); process.exit(1); });
function phone() {
  const e = createECDH("prime256v1"), auth = randomBytes(16), path = `/${randomUUID()}`; e.generateKeys();
  const read = (b) => {
    const salt = b.subarray(0, 16), theirs = b.subarray(21, 21 + b[20]), locked = b.subarray(21 + b[20]), key = (s, from, info, n) => Buffer.from(hkdfSync("sha256", from, s, info, n)), inner = key(auth, e.computeSecret(theirs), Buffer.concat([Buffer.from("WebPush: info\0"), e.getPublicKey(), theirs]), 32);
    const d = createDecipheriv("aes-128-gcm", key(salt, inner, "Content-Encoding: aes128gcm\0", 16), key(salt, inner, "Content-Encoding: nonce\0", 12)); d.setAuthTag(locked.subarray(-16));
    const t = Buffer.concat([d.update(locked.subarray(0, -16)), d.final()]); return JSON.parse(t.subarray(0, t.lastIndexOf(2)));
  };
  return { address: { endpoint: `http://127.0.0.1:${PUSH_AT}${path}`, keys: { p256dh: e.getPublicKey().toString("base64url"), auth: auth.toString("base64url") } }, got: () => (came.get(path) ?? []).map(read) };
}
const soon = async (is) => { for (let i = 0; i < 100; i++) { if (is()) return true; await wait(50); } return false; };

const meena = await signedIn("hi"), ravi = browser("ta"), arjun = await signedIn("en"), stranger = browser();
const link = (b, token, a) => b.ask("/api/buddy/with", { ...(a.do !== "stop" && { language: b.language }), ...a, token }), look = (token, b = ravi) => link(b, token, { do: "look" });
const show = (moved, more = {}) => meena.buddy({ do: "show", days: moved.map((n) => ({ day: dayIn(DAY, n), what: "moved" })), zone: DAY, ...more });

part("Inviting");
const none = await stranger.buddy(); if (none.status === 404) { console.error("The switch `buddy` is off in this app."); process.exit(1); }
check("nobody signed in: only that", none.status === 200 && none.text === '{"in":false}', none.text);
const INVITE = { do: "invite", me: "Meena", other: "Ravi", shows: ["week", "last"], quiet_ok: true, language: "hi", zone: DAY };
check("no invitation without the yes for health data", (await meena.buddy(INVITE)).said?.why === "no_yes"); await meena.ask("/api/account", { do: "yes", words: "1" });
const { said: made } = await meena.buddy(INVITE), sentLink = made?.token ?? "", KEY = randomBytes(32).toString("base64url"); let token = sentLink; check("the invitation gives a link, this once", /^[\w-]{43}$/.test(token), made); check("and then only how it stands", !(await meena.buddy()).text.includes(token));
const asked = (await look(token)).said; check("before the yes: who asks and what would be seen, and no day", asked?.state === "asked" && asked.from === "Meena" && !("them" in asked), asked);
const on = (await link(ravi, token, { do: "yes", key: KEY, zone: DAY })).said; check("the link that was sent is worth nothing after the yes", (await look(sentLink, meena)).said?.why === "answered" && !(await look(sentLink)).text.includes("Meena")); token = KEY; check("the yes", on?.state === "on" && on.them.today === "not_yet" && on.left === 3, on);

part("Seeing");
check("the day is sent", (await show([-1, 0], { plan: [dayIn(DAY, 2)], last: "sit_to_stand" })).said?.kept === true);
const seen = (await look(token)).said; check("the buddy sees it, with only what is switched on", seen?.them?.today === "moved" && seen.them.week.length === 2 && seen.them.last?.id === "sit_to_stand" && !("plan" in seen.them) && !("cheers" in seen.them), seen);
check("the movement is named in their own language", /[\u0b80-\u0bff]/.test(seen?.them?.last?.name ?? ""), seen?.them);
check("the person is shown what the buddy sees", JSON.stringify((await meena.buddy()).said.pair.seen_as.week) === JSON.stringify(seen.them.week));
check("a day with more in it is refused whole", (await meena.buddy({ do: "show", zone: DAY, days: [{ day: dayIn(DAY), what: "moved", weight: 70 }] })).status === 400);
await meena.buddy({ do: "change", shows: [] }); const less = (await look(token)).said.them; check("switched off is gone at once", !("week" in less) && !("last" in less), less); await meena.buddy({ do: "change", shows: ["week"] }); await show([-1, 0]);

const FOUR = { workout: { moves: ["sit_to_stand", "walk"], minutes: 12, reps: 24, on: true }, meals: { breakfast: ["roti", "dal"], lunch: ["our_own_curry"] }, sleep: 5.5, meds: { taken: 2, of: 2 } }, close = on.can.includes("eat");
const sql = async (sql) => { const r = await fetch(`${BASE}/test/sql`, { method: "POST", headers: { apikey: "stand-in-secret", "content-type": "application/json" }, body: JSON.stringify({ sql }) }); if (!r.ok) throw new Error(`The stand-in at ${BASE} can't be looked into (${r.status}). Give it with --base=`); return r.json(); };
/** What our database has written down about her side of it. */
const HER = !close ? "" : `'${(await sql("select s.pair from private.pair_sides s join private.pairs p on p.id = s.pair where s.name = 'Meena' and s.side = 'person' order by p.made_at desc limit 1"))[0].pair}'`, inside = async () => (await sql(`select s.shows, to_jsonb(s) -> 'closer' as closer from private.pair_sides s where s.pair = ${HER} and s.side = 'person'`))[0];
if (!close) {
  left.push("a little more of today: the switch `close` is off");
  check("with that switch off its four ticks and its two lines are refused, like any other word", (await meena.buddy({ do: "change", shows: ["meals"] })).status === 400 && (await show([-1, 0], { closer: { day: dayIn(DAY), sleep: 5 } })).status === 400 && (await meena.buddy({ do: "nudge", what: "eat" })).status === 400);
} else {
  part("A little more of today"); const parts = Object.keys(FOUR), send = (more = FOUR) => show([-1, 0], { closer: { day: dayIn(DAY), ...more } }), them = async (b = ravi) => (await look(token, b)).said.them, choose = async (shows) => { let { pair } = (await meena.buddy()).said; for (const one of ["week", "plan", "last", "cheers", ...parts]) { const on = shows.includes(one); if (on !== pair.mine.shows.includes(one)) ({ pair } = (await meena.buddy({ do: "change", tick: { show: one, on }, ...(on && { yes: pair.until }) })).said); } return pair; }, has = (x) => parts.filter((p) => p in (x ?? {})).join();
  await send(); check("nothing is ticked: it isn't seen, and isn't written down", has(await them()) === "" && JSON.stringify((await inside())?.closer) === "{}", await inside());
  for (const p of parts) {
    await choose(parts.filter((x) => x !== p)); await send(); const without = await them(), row = await inside(); check(`${p}: the other three are ticked, so this one isn't seen or written down`, has(without) === parts.filter((x) => x !== p).join() && !(p in row.closer), [without, row]);
    await choose([p]); await send(); const alone = await them(); check(`${p}: ticked, and only this is seen, and she is shown the same`, has(alone) === p && alone[p] !== null && JSON.stringify((await meena.buddy()).said.pair.seen_as[p]) !== undefined, alone);
    await choose([]); check(`${p}: taken back, and wiped in the same moment`, has(await them()) === "" && JSON.stringify((await inside()).closer) === "{}", await inside());
  }
  await choose(["week", ...parts]); await send(); const all = await them(), english = await them(stranger);
  check("it reads in his language, a dish we don't know is only something else, and two tablets are two numbers", /[\u0b80-\u0bff]/.test(all.meals.breakfast[0].name) && english.meals.lunch[0].name === "something else" && english.workout.names.join() === "Sit to stand,Walk" && english.workout.on === true && english.sleep === 5.5 && JSON.stringify(english.meds) === '{"taken":2,"of":2}', [all, english]);
  // Two tabs: one takes all four back, and the other, which still shows them, changes something else.
  const old = (await meena.buddy()).said.pair; await choose(["week"]); for (const change of [{ tick: { show: "plan", on: true } }, { shows: ["week", ...parts] }, { shows: ["week", ...parts], yes: old.until }]) await meena.buddy({ do: "change", ...change }); await send(); check("what one tab took back, an old tab can't bring back with its whole list", has(await them()) === "" && JSON.stringify((await inside()).closer) === "{}", await inside()); await choose(["week", ...parts]); await send();
  const words = [{ meds: { taken: 1, of: 2, name: "Telma 40" } }, { meds: "Telma 40" }, { meals: { breakfast: ["Telma 40"] } }, { sleep: "badly" }, { workout: { ...FOUR.workout, why: "chest pain" } }, { mood: "low" }, { weight: 70 }]; check("a medicine's name, a word of hers or anything else is refused whole", (await Promise.all(words.map(send))).every((r) => r.status === 400)); await send({ meals: { breakfast: ["telma_40"] } }); check("and one that looks like a dish is forgotten on the way", !JSON.stringify([await inside(), await them(stranger)]).includes("telma"));
  // A new link: what was ticked was for him, and not for whoever says yes to this one.
  const before = (await meena.buddy()).said.pair.until, again = (await meena.buddy({ do: "again" })).said.token, NEXT = randomBytes(32).toString("base64url"), offer = (await look(again, stranger)).said; check("a new link offers none of the four, and nothing of them is left", offer?.state === "asked" && !has(Object.fromEntries(offer.shows.map((x) => [x, 1]))) && JSON.stringify((await inside()).closer) === "{}", [offer, await inside()]);
  check("while nobody has said yes none can be ticked", (await meena.buddy({ do: "change", tick: { show: "meds", on: true }, yes: (await meena.buddy()).said.pair.until })).said?.why === "none"); await link(ravi, again, { do: "yes", key: NEXT, zone: DAY }); token = NEXT; await send();
  check("whoever says yes to it sees none of the four", has(await them()) === "" && JSON.stringify((await inside()).closer) === "{}", await inside()); check("and an old page can't tick one for them", (await meena.buddy({ do: "change", tick: { show: "meds", on: true }, yes: before })).said?.why === "none" && (await meena.buddy({ do: "change", shows: ["week", ...parts], yes: before })).status === 200 && has(await them()) === ""); await choose(["week", ...parts]);
  await send(); check("he sends the two new lines", (await link(ravi, token, { do: "nudge", what: "eat" })).said?.left === 2 && (await meena.buddy()).said.pair.nudges[0].what === "eat");
  // so that the next part begins as if none had been sent, and none of its looks is one too many for a minute
  await sql(`delete from private.nudges where pair = ${HER}`); await sql(`delete from private.link_uses where pair = ${HER}`);
}

part("Nudging");
const hers = phone(), his = phone(), turned = await meena.push({ do: "on", address: hers.address, kinds: ["nudge", "back"], language: "hi", zone: DAY }), pushes = turned.status === 200;
if (!pushes) left.push(`notifications (${turned.status} ${turned.said?.why ?? ""}): the app needs the switch \`push\`, the keys, TAAL_MODE=sample and TAAL_TEST_PUSH_AT=http://127.0.0.1:${PUSH_AT}`);
else { const r = await ravi.ask("/api/push/with", { do: "on", token, address: his.address, kinds: ["nudge", "quiet"], language: "ta", zone: DAY }); check("both switch notifications on", r.said?.kinds?.length === 2, r.text); await meena.push({ do: "days", days: [-1, 0].map((n) => ({ day: dayIn(DAY, n), what: "moved" })) }); }
const ten = await Promise.all(Array.from({ length: 10 }, () => link(ravi, token, { do: "nudge", what: "proud" }))); check("ten nudges at once: three count", ten.filter((r) => r.status === 200).length === 3 && ten.filter((r) => r.said?.why === "enough").length === 7, ten.map((r) => r.status));
const back = await meena.buddy({ do: "nudge", what: "thanks" }); check("she sees them, and sends one back", back.said?.pair?.nudges.length === 3 && back.said.pair.left === 2, back.text); check("only from the list", (await link(ravi, token, { do: "nudge", what: "Hello!" })).status === 400);
check("he sees hers", (await look(token)).said.nudges.map((n) => n.what).join() === "thanks");
if (pushes) {
  check("the lock screens show them, in each one's language", (await soon(() => hers.got().length === 3 && his.got().length === 1)) && hers.got()[0].body.startsWith("Ravi: ") && /[\u0900-\u097f]/.test(hers.got()[0].body) && /^Meena: [\u0b80-\u0bff]/.test(his.got()[0].body), [hers.got(), his.got()]);
  check("a tap leads to a page of ours, without the link", hers.got()[0]?.url === "/buddy" && his.got()[0]?.url === "/with" && !JSON.stringify(his.got()).includes(token));
  const before = JSON.stringify((await look(token)).said); await meena.push({ do: "hold", how: "until_moved" }); check("the buddy sees nothing of a hold", JSON.stringify((await look(token)).said) === before); await meena.push({ do: "hold", how: "off" });
  check("only known push services", (await meena.push({ do: "on", address: { ...hers.address, endpoint: "https://elsewhere.example/x" }, kinds: ["nudge"], language: "hi", zone: DAY })).said?.why === "place");
}

part("Moving together");
const him = (s) => ravi.ask("/api/together/with", { do: s, token }), first = await Promise.all([meena.step("ready"), him("ready")]);
if (first[0].status === 404 && !first[0].said?.why) left.push("moving together: its switch is off");
else {
  const [a, b] = [(await meena.step("here")).said, (await him("here")).said]; check("two who tap at the same moment get the same start, a few seconds ahead", a?.start > a?.now && a.start === b.start && a.start - a.now <= 6000, [a, b]);
  check("one leaves, the other goes on", (await him("leave")).status === 200 && (await meena.step("here")).said.start === a.start); check("only for two", (await arjun.step("here")).said?.why === "none");
}

part("The round");
const round = (secret = CRON) => fetch(`${AT}/api/push/due`, { headers: secret ? { authorization: `Bearer ${secret}` } : {} });
if (pushes) check("without the secret: nothing", (await round("not-the-secret-at-all")).status === 401 && (await round("")).status === 401);
if (!CRON || !pushes) left.push("the round: it needs notifications, and CRON_SECRET in this shell");
else {
  const r = await round(), counts = await r.json(); check("with it: how many, and to nobody by name", r.status === 200 && Object.keys(counts).sort().join() === "gone,later,lost,no,sent", counts);
  // Asked for again with a place where it is night.
  const at = async (zone) => meena.push({ do: "on", address: hers.address, kinds: ["nudge", "back"], language: "hi", zone });
  if (!has("clock")) left.push("quiet days, and the night: run it with --clock");
  else {
    const clock = (days) => fetch(`${BASE}/test/clock`, { method: "POST", headers: { apikey: "stand-in-secret", "content-type": "application/json" }, body: JSON.stringify({ days }) }), was = hers.got().length, wasHis = his.got().length;
    try {
      await clock(4); await Promise.all([round(), round(), round()]); check("three quiet days: one message to each, though three rounds ran at once", (await soon(() => his.got().length > wasHis && hers.got().length > was)) && his.got().at(-1).tag === "taal-quiet" && hers.got().at(-1).tag === "taal-back.moves", [hers.got().slice(was), his.got().slice(wasHis)]);
      check("and his page says so", (await look(token)).said.them.quiet === true); await round(); await wait(200); check("once for each spell", his.got().length === wasHis + 1 && hers.got().length === was + 1, [hers.got().slice(was), his.got().slice(wasHis)]);
      await at(NIGHT); const n = hers.got().length; check("a new day, new nudges", (await link(ravi, token, { do: "nudge", what: "here" })).status === 200); await round(); await wait(300); check("nothing at night", hers.got().length === n);
      await at(DAY); await round(); check("it comes in the morning", (await soon(() => hers.got().length === n + 1)) && hers.got().at(-1).tag === "taal-nudge", hers.got().slice(n));
    } finally { await clock(0); }
  }
}

part("Stopping");
const never = randomBytes(32).toString("base64url"); check("the buddy stops", (await link(ravi, token, { do: "stop" })).text === '{"state":"over"}');
const same = new Set(); for (const t of [token, sentLink, never, "../x", ""]) for (const a of [{ do: "look" }, { do: "yes", key: randomBytes(32).toString("base64url"), zone: DAY }, { do: "nudge", what: "go" }, { do: "stop" }]) for (const who of [ravi, meena]) same.add(whole(await link(who, t, a)));
check("then the link opens nothing, and says what a stranger's says, to the letter", same.size === 1 && [...same][0].startsWith("404"), [...same]);
const after = (await meena.buddy()).said; check("she is told, and nothing of it is left", after.pair === null && after.ended === true, after); if (close) check("what she showed of today is gone from the database too", !(await inside()), await inside());
if (pushes) check("his address is gone too", (await ravi.ask("/api/push/with", { do: "look", token, endpoint: his.address.endpoint })).said?.why === "nothing");

part("A friend with an account");
const second = (await meena.buddy({ ...INVITE, other: undefined, shows: ["cheers"] })).said.token, take = (b, me) => b.buddy({ do: "take", token: second, me, shares: false, shows: [], quiet_ok: false, zone: DAY }); check("not oneself", (await take(meena, "Meena")).said?.why === "own");
const race = await Promise.all(Array.from({ length: 4 }, () => take(arjun, "Arjun"))), took = race.filter((r) => r.status === 200); check("four taps at once take it once, and all of them hear so", took.length === 4 && took.every((r) => r.said.pair.them.name === "Meena"), race.map((r) => [r.status, r.said?.why]));
check("the link is worth nothing now", (await look(second)).said?.why === "answered");
await arjun.ask("/api/account", { do: "yes", words: "1" }); const shares = await arjun.buddy({ do: "change", shares: true, shows: ["week"] }); check("he shows his own days back", shares.said?.pair?.seen_as?.name === "Arjun", shares.text); check("and she sees them", (await meena.buddy()).said.pair.them?.name === "Arjun");
await meena.buddy({ do: "stop" }); const [m, a] = [(await meena.buddy()).said, (await arjun.buddy()).said]; check("she stops: gone for both", m.pair === null && a.pair === null, [m, a]);

service.close();
console.log(`\n${good} right, ${bad.length} wrong.${left.length ? `\nNot tried:\n  ${left.join("\n  ")}` : ""}`);
process.exit(bad.length ? 1 : 0);

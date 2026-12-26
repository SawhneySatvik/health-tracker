// How well talk at home is understood: `node scripts/measure-home.mjs [all | en | fresh] [http://127.0.0.1:3310]`, against a running app with a key.
// About 0.003 credits a sentence, so about a quarter of a credit for all of them. It only runs when somebody asks for it.
import { readFileSync } from "node:fs";
const [only, base = "http://127.0.0.1:3310"] = process.argv.slice(2);
const { says } = JSON.parse(readFileSync(new URL("../content/questions/home.json", import.meta.url), "utf8"));
const days = ["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"], short = ["sat", "sun", "mon", "tue", "wed", "thu", "fri"];
const moves = [["floor_press", "one_arm_row", "reverse_fly"], ["goblet_squat", "romanian_deadlift"], [], ["floor_press", "one_arm_row"], ["goblet_squat"], [], []];
const about = { name: "Asha", goal: "stronger", gate: "go", careful: [], knows: [], facts: ["Today: Slept 6 h 30"], week: days.map((day, n) => ({ day, name: short[n], moves: moves[n], done: false })) };
const medicines = [{ id: crypto.randomUUID(), name: "Telma 40", ingredient: "telmisartan", strength: null, times: ["08:00"], food: "any", active: true }];
const short_of = (d) => short[days.indexOf(d)];
async function one([language, words]) {
  const form = new FormData(); form.set("ask", JSON.stringify({ words, language, realm: "move", now: "2026-12-26T09:00:00Z", zone: "Asia/Kolkata", only_log: false, aloud: false, said: [], medicines, meals: null, usual: {}, about }));
  const start = Date.now(), r = await fetch(`${base}/api/home`, { method: "POST", body: form }), all = (await r.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l)), find = (is) => all.find((e) => e.is === is), w = find("plan")?.wish;
  const got = w ? [w.do, w.what, short_of(w.day), w.to ?? (w.to_day && short_of(w.to_day))].filter(Boolean).join(" ") : find("open") ? `open ${find("open").place}` : find("danger") ? "danger" : find("lines") && !["answer"].includes(find("say") && !/^(Noted|Did I)/.test(find("say").words) && language === "en" ? "answer" : "") ? "log" : find("say") ? "answer" : find("lost") ? "lost" : "nothing";
  return { got, said: find("say")?.words ?? "", ms: Date.now() - start, credits: find("end")?.credits ?? 0, keeps: find("remember")?.fact };
}
let right = 0, credits = 0; const times = [], wrong = [], list = says.filter(([l, , , kind]) => !only || only === "all" || only === l || only === kind);
for (let i = 0; i < list.length; i += 2) for (const [k, r] of (await Promise.all(list.slice(i, i + 2).map(one))).entries()) {
  const [l, words, want] = list[i + k]; credits += r.credits; times.push(r.ms); if (r.keeps) console.log(`${l}  ${words}\n    wants to remember “${r.keeps}”`);
  if (r.got === want) right++; else wrong.push(`${l}  ${words}\n    wanted ${want}\n    got    ${r.got}${r.said ? `   “${r.said}”` : ""}`);
}
times.sort((a, b) => a - b); console.log(wrong.join("\n")); console.log(`\n${right} of ${list.length} right. Middle ${times[times.length >> 1]} ms, slowest ${times.at(-1)} ms. ${credits.toFixed(2)} credits.`);

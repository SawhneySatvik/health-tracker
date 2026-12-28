import "server-only";
import { ABOUT_PARTS, CODE, featuresOf, ISSUES, MEASURED, nameOf, privacyParts, safetyParts, SARVAM_POLICY, textOf, ways, type Counts, type Section, type Switches } from "@/screens/plain/pages";
import { LANGUAGES, TAUGHT } from "@/screens/shell/languages";
import { sayIn } from "@/screens/shell/say";
import { SWITCHES } from "@/switches";
import table from "../../content/food/dishes.json";
import about from "../../content/words/new/about.json";
import features from "../../content/words/new/features.json";
import privacy from "../../content/words/new/privacy.json";
import safety from "../../content/words/new/safety.json";
import { ids } from "./cards";

const SITE = "https://taal-health.vercel.app";
/** The numbers on the plain pages are counted when the app is built, never typed. */
export const counts = (): Counts => ({ moves: ids().length, dishes: table.dishes.length, languages: TAUGHT.length, doctor: LANGUAGES.length });

/** /features, /safety, /privacy and /about in English, one after the other, with nothing added and nothing left out. */
export function plainText(on: Switches = SWITCHES, n: Counts = counts()): string {
  const f = sayIn(features, "en"), s = sayIn(safety, "en"), p = sayIn(privacy, "en"), a = sayIn(about, "en"), { despair, wrong, languages } = MEASURED;
  const part = <K extends string>(say: (key: K, blanks?: Record<string, string | number>) => string, { title, lines }: Section<K>, blanks?: Record<string, number>, more: string[] = []) => ["", `### ${say(title)}`, "", ...lines.map((l) => `- ${say(l, blanks)}`), ...more];
  const LINKS: Record<string, string[]> = { "privacy.sarvam": [`- ${p("privacy.sarvam.link")}: ${SARVAM_POLICY}`], "privacy.yours": [`- ${p("privacy.yours.go")}: ${SITE}/you#data`], "privacy.ask": [`- ${p("privacy.ask.go")}: ${ISSUES}`], "about.made": [`- ${a("about.made.go")}: ${CODE}`], "about.report": [`- ${a("about.report.go")}: ${ISSUES}`] };
  return [
    "# Taal", "", `> ${a("about.lead")}`, "", a("about.title"),
    "", `## ${f("features.title")}`, "", `${SITE}/features`, "", f("features.lead"), "",
    ...featuresOf(on).map((x) => `- [${f(nameOf(x), x.count && { n: n[x.count] })}](${SITE}${x.href}): ${f(textOf(x), x.count && { n: n[x.count] })}${x.after ? ` ${f("features.after")}` : ""}`),
    "", `## ${s("safety.title")}`, "", `${SITE}/safety`, "", s("safety.lead"), "", `- 112: ${s("safety.112")}`, `- 14416: ${s("safety.14416")}`,
    ...safetyParts(on).flatMap((x) => part(s, x, { n: languages }, x.title === "safety.misses" ? [`- ${s("safety.misses.found", { n: despair.found, all: despair.all })} ${s("safety.misses.found.text", { off: despair.offline })}`, `- ${s("safety.misses.wrong", { n: wrong.stopped, all: wrong.all })} ${s("safety.misses.wrong.text")}`, `- ${s("safety.misses.how", { n: languages })}`] : [])),
    "", `## ${p("privacy.title")}`, "", `${SITE}/privacy`, "", p("privacy.lead"), "",
    `| | ${p("privacy.way.device")} | Sarvam | ${p("privacy.way.account")} |`, "|---|---|---|---|", ...ways(on).map((w) => `| ${p(w.row)} | ${([w.device, w.sarvam, w.account] as const).map((is) => p(`privacy.is.${is}`)).join(" | ")} |`), "", p("privacy.way.note"),
    ...privacyParts(on).flatMap((x) => part(p, x, undefined, LINKS[x.title])),
    "", "## About", "", `${SITE}/about`, ...ABOUT_PARTS.flatMap((x) => part(a, x, { n: n.languages }, LINKS[x.title])), "",
  ].join("\n");
}

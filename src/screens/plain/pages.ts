// What the four plain pages say, in their order. The pages draw from this and `/llms.txt` is written from it, so they can't come to say different things.
// Every sentence was taken from the code on 28 December 2026. Whoever changes what is kept, sent or checked changes the sentence too: `plain.test.ts` holds the parts that can be held.
import type { Switch } from "@/switches";
import about from "../../../content/words/new/about.json";
import features from "../../../content/words/new/features.json";
import privacy from "../../../content/words/new/privacy.json";
import safety from "../../../content/words/new/safety.json";

export type Switches = Record<Switch, boolean>;
export const CODE = "https://github.com/SawhneySatvik/health-tracker", ISSUES = `${CODE}/issues`, SARVAM_POLICY = "https://www.sarvam.ai/privacy-policy";

/** Counted on 26 and 27 December 2026, over live calls: doc/TESTING.md, "Danger". */
export const MEASURED = { languages: 11, despair: { found: 95, all: 100, offline: 70 }, wrong: { stopped: 15, all: 314 } };
/** What the pages count, from the files themselves (`src/server/plain.ts`). */
export interface Counts { moves: number; dishes: number; languages: number; doctor: number }

export type PrivacyKey = keyof typeof privacy; export type SafetyKey = keyof typeof safety; export type FeatureKey = keyof typeof features; export type AboutKey = keyof typeof about;
export interface Section<K> { title: K; lines: K[] }

type Is = "kept" | "sent" | "part" | "never";
/** What happens to each thing: on this device, at Sarvam, and in an account. */
export const ways = (on: Switches): { row: PrivacyKey; device: Is; sarvam: Is; account: Is }[] => [
  { row: "privacy.row.voice", device: "never", sarvam: "sent", account: "never" },
  { row: "privacy.row.days", device: "kept", sarvam: "part", account: "kept" },
  { row: "privacy.row.setup", device: "kept", sarvam: "sent", account: "kept" },
  { row: "privacy.row.health", device: "kept", sarvam: "part", account: "kept" },
  { row: "privacy.row.photo", device: "never", sarvam: "sent", account: "never" },
  ...(on.camera ? [{ row: "privacy.row.camera", device: "never", sarvam: "never", account: "never" } as const] : []),
  { row: "privacy.row.mind", device: "never", sarvam: "sent", account: "never" },
  ...(on.amma ? [{ row: "privacy.row.amma", device: "kept", sarvam: "never", account: "never" } as const] : []),
];
/** The switches whose part this page speaks of. A new one has to be thought about here, or the test stops the build. */
export const PRIVACY_KNOWS: Switch[] = ["camera", "amma", "buddy", "push", "together", "card", "welcome", "replan", "front", "body", "story", "flows", "places", "meals", "watch", "close", "tour"];
/** Not spoken of yet, so they can't go live before they are. */
export const PRIVACY_OWES: Switch[] = ["sleep", "ring"];

export const privacyParts = (on: Switches): Section<PrivacyKey>[] => [
  { title: "privacy.device", lines: ["privacy.device.1", "privacy.device.wait", ...(on.amma ? ["privacy.device.2" as const] : []), "privacy.device.3", ...(on.meals ? ["privacy.device.4" as const] : [])] },
  { title: "privacy.sarvam", lines: ["privacy.sarvam.1", "privacy.sarvam.2", "privacy.sarvam.3", "privacy.sarvam.4", "privacy.sarvam.5", "privacy.sarvam.6", "privacy.sarvam.policy"] },
  { title: "privacy.server", lines: ["privacy.server.1", "privacy.server.2", "privacy.server.3", "privacy.server.4", "privacy.server.5"] },
  { title: "privacy.account", lines: ["privacy.account.1", "privacy.account.2", "privacy.account.3", "privacy.account.4", "privacy.account.5"] },
  ...(on.camera ? [{ title: "privacy.camera", lines: ["privacy.camera.1", "privacy.camera.2", "privacy.camera.3"] } as Section<PrivacyKey>] : []),
  ...(on.buddy ? [{ title: "privacy.buddy", lines: [...(on.close ? ["privacy.buddy.close", "privacy.buddy.today"] : ["privacy.buddy.1"]), ...(on.together ? ["privacy.buddy.2"] : [])] } as Section<PrivacyKey>] : []),
  ...(on.push ? [{ title: "privacy.push", lines: ["privacy.push.1"] } as Section<PrivacyKey>] : []),
  { title: "privacy.yours", lines: ["privacy.yours.1", "privacy.yours.2"] },
  { title: "privacy.ask", lines: ["privacy.ask.1"] },
];
export const safetyParts = (on: Switches): Section<SafetyKey>[] => [
  { title: "safety.does", lines: ["safety.does.1", "safety.does.2", "safety.does.3", "safety.does.4", ...(on.amma ? ["safety.does.5" as const] : [])] },
  { title: "safety.misses", lines: ["safety.misses.1", "safety.misses.2", "safety.misses.3"] },
  { title: "safety.not", lines: ["safety.not.1", "safety.not.2", "safety.not.3", "safety.not.4"] },
  { title: "safety.before", lines: ["safety.before.1", "safety.before.2", "safety.before.3", "safety.before.4"] },
  ...(on.camera ? [{ title: "safety.camera", lines: ["safety.camera.1", on.watch ? "safety.camera.more" : "safety.camera.2"] } as Section<SafetyKey>] : []),
];
export const ABOUT_PARTS: Section<AboutKey>[] = [
  { title: "about.problem", lines: ["about.problem.1"] }, { title: "about.who", lines: ["about.who.1"] }, { title: "about.new", lines: ["about.new.1", "about.new.2"] },
  { title: "about.made", lines: ["about.made.1"] }, { title: "about.report", lines: ["about.report.1", "about.report.2"] },
];

export interface Feature { id: string; href: string; /** Which words it goes by, where they aren't those of its name. */ says?: string; /** Asks for setup first. */ after?: boolean; count?: keyof Counts }
/** Only what is open in this build. */
export const featuresOf = (on: Switches): Feature[] => [
  { id: "lesson", href: "/try" }, ...(on.camera ? [on.watch ? { id: "camera", says: "watch", href: "/sight" } : { id: "camera", href: "/try" }] : []), { id: "library", href: "/move", count: "moves" },
  { id: "week", href: "/setup" }, { id: "home", href: "/home", after: true }, { id: "meals", href: "/meals", after: true, count: "dishes" },
  { id: "plate", href: "/plate", after: true }, { id: "pain", href: "/pain" }, { id: "calm", href: "/calm" },
  { id: "mind", href: "/home", after: true }, { id: "paper", href: "/setup" }, { id: "doctor", href: "/doctor", count: "doctor" },
  { id: "catchup", href: "/home?catchup", after: true }, ...(on.buddy ? [{ id: "buddy", ...(on.close ? { says: "close" } : {}), href: "/buddy" }] : []), ...(on.card ? [{ id: "card", href: "/card", after: true }] : []), ...(on.front ? [{ id: "example", href: "/example" }] : []),
];
export const nameOf = (f: Feature) => `features.${f.says ?? f.id}` as FeatureKey, textOf = (f: Feature) => `features.${f.says ?? f.id}.text` as FeatureKey;

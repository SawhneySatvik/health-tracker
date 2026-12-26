// Draws every moment of a movement from the front, the side and three quarters, for the woman and the man, on one sheet.
//   node tools/sheet.mjs squat [folder]        a movement or a breath
//   node tools/sheet.mjs --wrong squat [folder]   its mistakes, each beside the right way
//   node tools/sheet.mjs --stress [folder]     hard poses with no card, to look at the skin
//   node tools/sheet.mjs --close [folder]      face, hands, shoulders and hips up close
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { mistaken } from "../src/stage/wrong.ts";
import { ROOT, shoot } from "./body/shoot.mjs";

const wrong = process.argv[2] === "--wrong", [what, to = "/tmp/taal-sheets"] = process.argv.slice(wrong ? 3 : 2);
if (!what) { console.error("Which movement? node tools/sheet.mjs squat"); process.exit(1); }
const { parse } = createRequire(join(ROOT, "packages/cards/package.json"))("yaml");
const person = (shape, height_cm) => ({ shape, height_cm, build: 0.5, muscle: 0.5, curves: 0.5, skin: "", hair: "", wear: "" });
const PAIR = [person("woman", 160), person("man", 173)], VIEWS = ["front", "side", "three_quarter"];

const STRESS = {
  "arms overhead": { arm_up: 172, arm_round: 15 },
  plank: { root_pitch: 78, arm_up: 78, wrist_bend: -78, ankle_up: 10, toes_up: 75, neck_bend: -8 },
  "cross-legged": { hip_bend: 95, hip_out: 45, hip_turn: 50, knee_bend: 130, arm_up: 32, arm_round: 25, elbow_bend: 25 },
  "downward dog": { root_pitch: 125, hip_bend: 95, arm_up: 172, arm_round: 15, ankle_up: 14, wrist_bend: -45 },
  "one-arm row": { root_pitch: 68, hip_bend: 82, knee_bend: 22, ankle_up: 10, arm_up_l: 68, arm_up_r: 40, arm_round_r: 170, elbow_bend_r: 95, neck_bend: -20 },
};
const CLOSE = [
  { label: "face", look: "head", up: 0.07, size: 0.36, views: ["front", "three_quarter", "side"], pose: {} },
  { label: "hand", look: "hand_l", size: 0.32, views: ["front", "side"], pose: { arm_up: 35, arm_round: 40, elbow_bend: 60 } },
  { label: "grip", look: "hand_l", size: 0.32, views: ["front", "side"], pose: { elbow_bend: 80 }, hands: "grip" },
  { label: "fist", look: "hand_l", size: 0.32, views: ["front", "side"], pose: { elbow_bend: 80 }, hands: "fist" },
  { label: "mudra", look: "hand_l", size: 0.32, views: ["front", "side"], pose: { elbow_bend: 80, forearm_turn: 80 }, hands: "mudra" },
  { label: "shoulders", look: "neck_01", size: 0.75, views: ["front", "back", "three_quarter"], pose: {} },
  { label: "arms forward", look: "neck_01", size: 0.75, views: ["front", "side", "three_quarter"], pose: { arm_up: 90 } },
  { label: "arms overhead", look: "neck_01", size: 0.85, views: ["front", "back", "three_quarter"], pose: { arm_up: 172, arm_round: 15 } },
  { label: "hips", look: "pelvis", size: 0.8, views: ["side", "back_three_quarter", "three_quarter"], pose: { root_pitch: 32, hip_bend: 118, hip_out: 14, hip_turn: 10, knee_bend: 113, ankle_up: 27, arm_up: 88 } },
];

function job() {
  if (what === "--stress") return { file: "stress", across: 6, w: 360, h: 380, cells: Object.entries(STRESS).flatMap(([label, pose]) => PAIR.flatMap((p) => ["front", "side", "three_quarter"].map((view) => ({ person: p, pose, view, label })))) };
  if (what === "--close") return { file: "close", across: 6, w: 360, h: 360, cells: CLOSE.flatMap((c) => { const pad = (list) => [...list, ...list].slice(0, 3); return PAIR.flatMap((p) => pad(c.views).map((view) => ({ person: p, pose: c.pose, hands: c.hands, view, label: c.label, at: c.look, up: c.up, size: c.size }))); }) };
  const at = ["moves", "breaths"].map((d) => join(ROOT, "content", d, `${what}.yaml`)).find(existsSync), card = parse(readFileSync(at, "utf8")), sides = card.sides === "both" ? ["both"] : ["left"];
  if (wrong) return { file: `${what}-wrong`, across: 6, w: 360, h: 400, cards: { [what]: card, ...Object.fromEntries(card.mistakes.map((m) => [`${what} ${m.id}`, mistaken(card, m.id)])) }, cells: card.mistakes.flatMap((m) => PAIR.flatMap((p) => [[what, m.view, "right"], [`${what} ${m.id}`, m.view, m.id], [`${what} ${m.id}`, m.view === "side" ? "three_quarter" : "side", m.id]].map(([id, view, label]) => ({ person: p, card: id, clock: { moment: m.moment, through: 1, side: sides[0] }, view, label })))) };
  return { file: what, across: 6, w: 360, h: 400, cards: { [what]: card }, cells: sides.flatMap((side) => card.moments.flatMap((m) => PAIR.flatMap((p) => VIEWS.map((view) => ({ person: p, card: what, clock: { moment: m.id, through: 1, side }, view, label: m.id }))))) };
}
const { file, ...spec } = job();
await shoot([{ file: join(to, `${file}.jpg`), spec }]);
process.exit(0);

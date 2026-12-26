"use client";
import type { DataOf, DeviceStore } from "@taal/store";
import { PlateBack } from "@/plate-turn";
import { toLog } from "./logs";
import { zoneHere } from "./taal";

/** The longest side, in dots. Enough to tell dal from curd, and small to send. */
const SIDE = 1024;
/** A smaller copy, drawn afresh. Where and when it was taken, and by which phone, stay behind with the original. */
export async function smaller(file: Blob): Promise<Blob> {
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const by = Math.min(1, SIDE / Math.max(picture.width, picture.height)), canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(picture.width * by)); canvas.height = Math.max(1, Math.round(picture.height * by));
    canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    return await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/jpeg", 0.82));
  } finally { picture.close(); }
}

export type Item = DataOf["meal"]["items"][number];
export type Slot = DataOf["meal"]["slot"];
/** What came of a photo. `items` are guesses, one of the usual measure each. */
export type Seen = { is: "seen"; items: Item[]; slot: Slot; others: number } | { is: "unread" | "offline" | "resting" | "lost" };
export async function look(file: Blob, signal?: AbortSignal): Promise<Seen> {
  if (!navigator.onLine) return { is: "offline" };
  let photo: Blob;
  try { photo = await smaller(file); } catch { return { is: "unread" }; }
  try {
    const form = new FormData(); form.set("photo", photo); form.set("zone", zoneHere());
    const r = await fetch("/api/plate", { method: "POST", body: form, signal: AbortSignal.any([AbortSignal.timeout(28_000), ...(signal ? [signal] : [])]) });
    if (!r.ok) return { is: ((await r.json().catch(() => ({}))) as { resting?: string }).resting ? "resting" : "lost" };
    const back = PlateBack.parse(await r.json()); if ("unread" in back) return { is: "unread" };
    const meals = back.lines.flatMap((l) => { const log = toLog(l, "photo"); return log?.kind === "meal" ? [log.data as DataOf["meal"]] : []; });
    return { is: "seen", items: meals.flatMap((m) => m.items), slot: meals[0]?.slot ?? "other", others: back.others };
  } catch { return { is: navigator.onLine ? "lost" : "offline" }; }
}

/** How much of a dish can be chosen, in its usual measure. Nought takes it off the plate. */
export const STEPS = [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 7, 8] as const;
const tidy = (n: number) => Math.round(n * 10) / 10;
/** That many of the usual measure, with its numbers worked out again. Half of "1 plate, 6 pieces" is half a plate. */
export function portion(i: Item, n: number): Item {
  const by = (r?: [number, number]) => r && ([tidy(r[0] * n), tidy(r[1] * n)] as [number, number]), much = /^(\d+(?:\.\d+)?)(.*)$/.exec(i.how_much), [grams, kcal, protein_g] = [by(i.grams), by(i.kcal), by(i.protein_g)];
  return { dish: i.dish, how_much: n === 1 ? i.how_much : much ? `${tidy(Number(much[1]) * n)}${much[2].replace(/,.*$/, "")}` : `${n} ${i.how_much}`, ...(grams && { grams }), ...(kcal && { kcal }), ...(protein_g && { protein_g }) };
}
/** Written down once the person has said it is right, never before. */
export const keepPlate = async (store: DeviceStore, slot: Slot, items: Item[]) => (await store.add({ kind: "meal", data: { slot, items }, source: "photo", sure: "confirmed" })).id;

import "server-only";
import type { Caller } from "@taal/sarvam-router";
import type { PaperBack } from "@/paper-turn.ts";
import { router } from "@/server/router.ts";
import { linesOf, textOf } from "./lines.ts";
import { chartIn } from "./meals.ts";
import { medicinesIn } from "./medicines.ts";

/** Sends the photo to be read and gives the job's number. Nothing is written down here. */
export async function startPaper(photo: Uint8Array, caller: Caller, signal?: AbortSignal): Promise<string> {
  const { value } = await router().readDocument({ bytes: photo, mime: "image/jpeg" }, 1, caller, { signal, deadline: Date.now() + 25_000 });
  return value.jobId;
}

/** What a paper says, as drafts. Every word in it comes from the paper. */
export function draftsOf(answer: unknown, sample = false): PaperBack {
  const got = textOf(answer); if (!got || (got.text.match(/\p{L}/gu)?.length ?? 0) < 20) return { is: "unread" };
  const lines = linesOf(got.text), { list, ...found } = medicinesIn(lines), diet = chartIn(lines);
  if (!found.medicines.length && !found.unsure.length && !found.stop.length && !diet) return { is: list ? "unread" : "other" };
  return { is: "read", ...found, meals: diet?.meals ?? null, chart: diet?.chart ?? [], part: got.part, sample };
}

/** How far it is. The page asks again until it is done. */
export async function lookAtPaper(job: string, caller: Caller, signal?: AbortSignal): Promise<PaperBack> {
  const o = { signal, deadline: Date.now() + 20_000 }, { status } = (await router().documentStatus(job, caller, o)).value;
  if (status === "failed" || status === "rejected") return { is: "unread" };
  if (status !== "completed" && status !== "partially_completed") return { is: "reading" };
  const { value, trace } = await router().documentResult(job, caller, o);
  return draftsOf(value, trace.sample);
}

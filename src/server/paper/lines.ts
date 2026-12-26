import "server-only";
import { z } from "zod";

/** Only what we use, and nothing is insisted on. The rest of the answer, with its link to the photo, goes no further than this file. */
const Answer = z.object({ status: z.string().optional().catch(undefined), documents: z.array(z.object({ partial: z.boolean().optional().catch(undefined), pages: z.array(z.object({ status: z.string().optional().catch(undefined), blocks: z.array(z.unknown()).catch([]) }).catch({ status: undefined, blocks: [] })).catch([]) }).catch({ partial: undefined, pages: [] })).catch([]) });
const Block = z.object({ text: z.string(), reading_order: z.number().catch(0) });

/** The page as text, in reading order. Null when the answer holds none. */
export function textOf(answer: unknown): { text: string; part: boolean } | null {
  const a = Answer.safeParse(answer); if (!a.success) return null;
  const pages = a.data.documents.flatMap((d) => d.pages), text = pages.map((p) => p.blocks.flatMap((b) => { const x = Block.safeParse(b); return x.success ? [x.data] : []; }).sort((x, y) => x.reading_order - y.reading_order).map((b) => b.text).join("\n")).join("\n");
  const part = a.data.status === "partially_completed" || a.data.documents.some((d) => d.partial) || pages.some((p) => p.status !== undefined && p.status !== "completed");
  return text.trim() ? { text, part } : null;
}

const RULE = /^[\s|:+-]*-{2,}[\s|:+-]*$/;
/** Tables can come as HTML. Rows and cells are written the way the others come. */
const plain = (text: string) => text.replace(/<\/tr>/gi, "\n").replace(/<\/t[dh]>/gi, " | ").replace(/<br\s*\/?>/gi, " ").replace(/<[a-z/][^>]*>/gi, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
/** One line of the paper each. A row of a table is one line, and a bare number in it keeps the name of its column: "Days 30". */
export function linesOf(text: string): string[] {
  const all = plain(text).split(/\r?\n/), out: string[] = []; let head: string[] | null = null;
  for (const [i, raw] of all.entries()) {
    if (RULE.test(raw)) continue;
    const row = raw.includes("|"), tidy = (s: string) => s.replace(/[\p{Cc}\p{Cf}]/gu, (c) => (c === "\u200c" || c === "\u200d" ? c : " ")).replace(/\*\*|__|^\s*#+\s*/g, "").replace(/\s+/g, " ").trim();
    if (!row) { head = null; const one = tidy(raw); if (one) out.push(one.slice(0, 240)); continue; }
    const cells = raw.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map(tidy);
    if (RULE.test(all[i + 1] ?? "")) { head = cells; }
    const said = cells.map((c, k) => (head && head !== cells && k && /^\d+$/.test(c) && head[k] && /\p{L}/u.test(head[k]) ? `${head[k]} ${c}` : c)).filter(Boolean).join(", "); if (said) out.push(said.slice(0, 240));
  }
  return out;
}

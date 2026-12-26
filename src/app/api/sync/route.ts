import { z } from "zod";
import { refusal, Unreachable, visit } from "@/server/account.ts";
import { failed, ours, refuse, within } from "@/server/http.ts";
import { later, sweep } from "@/server/lend/lend.ts";

export const maxDuration = 30;
const MOST = 3_000_000;
const mark = z.string().max(60).nullable(), Ask = z.discriminatedUnion("do", [
  z.strictObject({ do: z.literal("send"), person: z.uuid(), lines: z.array(z.unknown()).max(200) }), z.strictObject({ do: z.literal("since"), person: z.uuid(), mark }),
  z.strictObject({ do: z.literal("share"), person: z.uuid(), changes: z.array(z.unknown()).max(200), mark }), z.strictObject({ do: z.literal("settings"), person: z.uuid(), changed: z.record(z.string(), z.unknown()).nullable() }),
  z.strictObject({ do: z.literal("everything"), person: z.uuid() }), z.strictObject({ do: z.literal("delete"), person: z.uuid() }),
]);
type Ask = z.infer<typeof Ask>;
/** Each is one function in the database. It runs as the person, with their own token, so the database's own row rules hold whatever is sent here. */
const call = (a: Ask): [name: string, args?: Record<string, unknown>] => {
  switch (a.do) {
    case "send": return ["send_entries", { lines: a.lines }];
    case "since": return ["entries_since", a.mark ? { mark: a.mark } : {}];
    case "share": return ["share_things", { changes: a.changes, ...(a.mark && { mark: a.mark }) }];
    case "settings": return ["my_settings", { changed: a.changed }];
    case "everything": return ["everything"];
    case "delete": return ["delete_everything"];
  }
};

export async function POST(req: Request) {
  try {
    if (!ours(req)) return refuse("This only answers Taal's own pages.", 403);
    const v = visit(req); if (!v) return refuse("There are no accounts here yet.", 501);
    const body = await within(req, MOST); if (!body) return refuse("That is too much at once.", 413);
    let ask; try { ask = Ask.safeParse(JSON.parse(new TextDecoder().decode(body))); } catch { return refuse("Send JSON."); }
    if (!ask.success) return refuse("That request isn't in the right shape.");
    const person = await v.who();
    if (!person) { v.forget(); return v.answer({ error: "You are signed out.", why: "out" }, 401); }
    // Another tab may have signed in as someone else meanwhile. One person's days must never land in another's record.
    if (person.id !== ask.data.person) return v.answer({ error: "Someone else is signed in.", why: "other" }, 409);
    const { data, error } = await v.client.rpc(...call(ask.data)); if (error) return refusal(v, error.code);
    // A voice someone lent them is still at Sarvam. It is deleted there now, or tried again later.
    if (ask.data.do === "delete") { later(sweep); v.forget(); return v.answer({ ok: true }); }
    v.pass(person);
    return v.answer(data);
  } catch (e) { return e instanceof Unreachable ? Response.json({ error: e.message, why: "away" }, { status: 503 }) : failed(e); }
}

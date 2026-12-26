import { z } from "zod";
import { Entry, KINDS } from "./entry.ts";

/**
 * A log as it is kept and sent. The same as an `Entry`, with two things more: when the device wrote it, and room to be empty.
 * Removing a log adds a line that is `gone`, and empties every version of it. An `Entry` can't be empty, so screens never see those.
 */
export type Line = Omit<Entry, "data"> & { data: Entry["data"] | null; made_at: string };

const Empty = z.object({
  id: z.uuid(), person_id: z.uuid(), kind: z.enum(KINDS as [string, ...string[]]), happened_at: z.iso.datetime({ offset: true }), day: z.iso.date(),
  source: z.string(), sure: z.string(), data: z.null(), replaces: z.uuid().nullable(), gone: z.boolean(),
});

const bare = ({ made_at: _made, ...entry }: Line) => entry;
/** The entry inside a line, or an error that says what is wrong with it. */
export const entryIn = (line: Line): Entry => Entry.parse(bare(line));

type Read = { entry: Entry | null; known: boolean };
// A line never changes, so it is checked once. This is what keeps a year of logs quick.
const seen = new WeakMap<Line, Read>();
/** `known` is false for a line from a newer app, in a shape this one can't read. It is kept for after an update, and not shown. */
function read(line: Line): Read {
  const before = seen.get(line);
  if (before) return before;
  const full = Entry.safeParse(bare(line)), entry = full.success && !full.data.gone ? full.data : null;
  const now = { entry, known: entry !== null || Empty.safeParse(line).success };
  seen.set(line, now);
  return now;
}

/** Lines that are versions of the same log, together. Two fixes made apart share the line they both replace, even if that one never came. */
export function versions(lines: Line[]): Line[][] {
  const byId = new Map(lines.map((l) => [l.id, l]));
  const first = (line: Line) => {
    const passed = new Set<string>();
    let id = line.id;
    for (let l: Line | undefined = line; l?.replaces && !passed.has(l.id); l = byId.get(l.replaces)) { passed.add(l.id); id = l.replaces; }
    return id;
  };
  const logs = new Map<string, Line[]>();
  for (const l of lines) { const id = first(l), log = logs.get(id); if (log) log.push(l); else logs.set(id, [l]); }
  return [...logs.values()];
}

/**
 * The version to show: the one that nothing replaces. Of two fixes made on two phones that hadn't heard of each other, the later one by their
 * own clocks. A fix made after seeing another always wins over it, whatever the clocks say. Once removed, nothing is shown.
 */
export function newest(log: Line[]): Line | null {
  if (log.some((l) => l.gone)) return null;
  const replaced = new Set(log.map((l) => l.replaces));
  return log.filter((l) => !replaced.has(l.id) && l.data).sort((a, b) => Date.parse(a.made_at) - Date.parse(b.made_at) || (a.id < b.id ? -1 : 1)).at(-1) ?? null;
}

/** What there is to show now, in the order it happened. */
export const current = (lines: Line[]): Entry[] =>
  versions(lines.filter((l) => read(l).known)).flatMap((log) => { const line = newest(log), entry = line && read(line).entry; return entry ? [entry] : []; })
    .sort((a, b) => Date.parse(a.happened_at) - Date.parse(b.happened_at) || (a.id < b.id ? -1 : 1));

/** Lines that still hold something although their log was removed, now emptied. */
export const emptied = (lines: Line[]): Line[] =>
  versions(lines).filter((log) => log.some((l) => l.gone)).flat().filter((l) => l.data !== null).map((l) => ({ ...l, data: null }));

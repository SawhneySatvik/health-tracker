// What a buddy would see if they said yes now: from the same days this device would send, put together the way the database does it (`private.shown`), so that it can be drawn by the same lines.
import type { Show, Shown } from "@/buddy/shapes";
import type { Close } from "@/buddy/lists";
import type { Told } from "@/device/buddy";

export function previewOf({ name, day, told, shows, move, closer }: { name: string; /** Their own today. */ day: string; told: Told; shows: readonly Show[]; /** What the last movement is called. */ move: (id: string) => string; /** The four of today, already only what is ticked. */ closer?: Pick<Shown, Close> }): Shown {
  const on = (s: Show) => shows.includes(s);
  return {
    name, day, today: told.days.find((d) => d.day === day)?.what ?? "not_yet",
    ...(on("week") && { week: told.days.filter((d) => d.day <= day) }), ...(on("plan") && { plan: told.plan }), ...(on("last") && { last: told.last ? { id: told.last, name: move(told.last) } : null }), ...(on("cheers") && { cheers: 0 }),
    ...closer,
    // only after a yes can it have been quiet
    quiet: false,
  };
}

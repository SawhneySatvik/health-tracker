/** What our server says about whoever is signed in. */
export interface Answer { ready?: boolean; /** The ways to sign in that are on. */ google?: boolean; email?: boolean; in: boolean; gone?: boolean; id?: string; name?: string | null; agreed?: boolean; logs?: number; things?: number }
/** What this device holds. `local`: it was never joined to an account. `gone`: it heard that its account was deleted. The sign-in is told that only once. */
export interface Here { local: boolean; id: string; name: string | null; empty: boolean; gone?: boolean }

/**
 * Where someone stands, and so what the account page says:
 * - `off`: signing in isn't ready here. `out`: they can sign in.
 * - `ask`: signed in, and not asked yet whether anything may leave this device. `paused`: they took that yes back.
 * - `join`: this device holds something, so it is asked whether that is theirs. `fetch`: it holds nothing, so theirs can come down.
 * - `on`: joined. `ended`: it was, and the sign-in ran out. `gone`: the account was deleted from another device.
 * - `other`: this device holds the days of someone else's account.
 */
export type Stage = "off" | "out" | "ask" | "paused" | "join" | "fetch" | "on" | "ended" | "gone" | "other";

export function stageOf(a: Answer, here: Here): Stage {
  if (!a.in) return here.local ? (a.ready ? "out" : "off") : a.gone || here.gone ? "gone" : "ended";
  // The same address under a new number: the old account was deleted, and they signed in once more.
  if (!here.local && here.id !== a.id) return here.name && here.name === a.name ? "gone" : "other";
  if (!a.agreed) return here.local ? "ask" : "paused";
  return here.local ? (here.empty ? "fetch" : "join") : "on";
}

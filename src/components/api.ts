export type Trace = { task: string; product: string; model: string; ms: number; credits: number; cached?: boolean; fallback?: string | boolean | null; sample?: boolean };
export type Heard = { text: string; language?: string; sample: boolean; trace: Trace[] };
export type Role = "trainer" | "dietitian" | "mind" | "sport";
export type Coached = {
  kind: "reply" | "danger" | "unavailable";
  reply: string;
  muscles?: string[];
  helplines?: { name: string; number: string }[];
  audio?: { mime: string; base64: string };
  sample: boolean;
  trace: Trace[];
};
export type Status = {
  mode: "live" | "sample";
  products: { name: string; tasks: string[]; model: string; state: "ready" | "untested" | "open" | "unavailable"; lastCall?: string; ms?: number; credits?: number; note?: string }[];
  ledger: { spent: number; cap: number };
  /** In sample mode, the only lines the coach has answers for. */
  samples?: string[];
};

/** Words for a person, from whatever went wrong. */
async function call<T>(url: string, init: RequestInit | undefined, what: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error(`${what} could not be reached. Check your connection and try again.`);
  }
  if (res.status === 404) throw new Error(`${what} is not switched on yet.`);
  if (!res.ok) {
    // The server's own words come first: it knows why it said no.
    const said = await res.json().then((j) => (typeof j?.error === "string" ? j.error : typeof j?.message === "string" ? j.message : ""), () => "");
    if (said) throw new Error(said);
    if (res.status === 429) throw new Error("Too many people are talking at once. Wait a few seconds and try again.");
    throw new Error(`${what} did not answer (error ${res.status}). Try again in a moment.`);
  }
  return (await res.json()) as T;
}

export const listen = (audio: Blob) => {
  const form = new FormData();
  form.append("audio", audio, audio.type.includes("mp4") ? "speech.mp4" : audio.type.includes("wav") ? "speech.wav" : "speech.webm");
  return call<Heard>("/api/listen", { method: "POST", body: form }, "The listener");
};
export const coach = (text: string, role?: Role) =>
  call<Coached>("/api/coach", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(role ? { text, role } : { text }) }, "The coach");
export const status = () => call<Status>("/api/status", { cache: "no-store" }, "The status page");

import type { Trace } from "./api";

const DOES: Record<string, string> = { hear: "Listened", check_safety: "Checked for danger", coach_reply: "Thought of a reply", speak: "Spoke", structure_log: "Sorted it" };

/** Which Sarvam product did what, how long it took and what it cost. */
export function TraceList({ trace }: { trace: Trace[] }) {
  if (!trace.length) return null;
  return (
    <ol className="trace" aria-label="What each Sarvam product did">
      {trace.map((t, i) => (
        <li key={i}>
          <span>{DOES[t.task] ?? t.task.replaceAll("_", " ")}</span>
          <span className="trace-who">{t.product}{t.fallback ? " (backup)" : ""}</span>
          <span className="num">{t.cached ? "saved" : t.sample ? "sample" : `${Math.round(t.ms)} ms`}</span>
          <span className="num">{t.sample || t.cached ? "0" : t.credits < 0.01 && t.credits > 0 ? "<0.01" : t.credits.toFixed(2)} cr</span>
        </li>
      ))}
    </ol>
  );
}

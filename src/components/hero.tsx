"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { BodyScene } from "@/scene/body-scene";
import { coach, listen, status, type Coached, type Role, type Trace } from "./api";
import { TraceList } from "./trace";
import { useMic } from "./use-mic";

/** The same muscles the coach uses for these words. See USES in src/server/coach.ts. */
const MOVES = [
  { name: "Bench press", groups: ["chest", "front_delts", "triceps"] },
  { name: "Squat", groups: ["quads", "glutes", "hamstrings"] },
  { name: "Deadlift", groups: ["hamstrings", "glutes", "lower_back", "traps", "forearms"] },
  { name: "Run", groups: ["calves", "quads", "hamstrings", "heart"] },
];
const MEAL = "Dal, two rotis, three eggs";
const ROLES: { id: Role; name: string }[] = [
  { id: "trainer", name: "Trainer" }, { id: "dietitian", name: "Dietitian" }, { id: "mind", name: "Mind" }, { id: "sport", name: "Sport" },
];
const plain = (g: string) => g.replaceAll("_", " ");

export function Hero() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<BodyScene | null>(null);
  const said = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const [noPicture, setNoPicture] = useState("");
  const [caption, setCaption] = useState("");
  const [pressed, setPressed] = useState("");
  const [text, setText] = useState("");
  const [role, setRole] = useState<Role>("trainer");
  const [busy, setBusy] = useState<"" | "Listening back" | "Thinking">("");
  const [problem, setProblem] = useState("");
  const [samples, setSamples] = useState<string[] | null>(null); // null means the live coach is on
  const [answer, setAnswer] = useState<(Coached & { asked: string }) | null>(null);

  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const { BodyScene } = await import("@/scene/body-scene");
        if (gone || !canvas.current) return;
        const s = new BodyScene(canvas.current);
        scene.current = s;
        await s.load();
      } catch (e) {
        if (!gone) setNoPicture(e instanceof Error && e.message.includes("loaded") ? "The body could not be loaded. Reload the page to try again." : "This browser cannot draw the body, because it has no WebGL. The coach box still works.");
      }
    })();
    return () => { gone = true; scene.current?.dispose(); scene.current = null; player.current?.pause(); };
  }, []);

  // With no live key the coach only knows a few saved lines, so offer those and say so.
  useEffect(() => { status().then((s) => { if (s.mode === "sample") setSamples(s.samples ?? []); }, () => {}); }, []);

  const show = (name: string, groups: string[]) => {
    const lit = scene.current?.light(groups) ?? [];
    setPressed(name);
    setCaption(lit.length ? `${name}: ${lit.map(plain).join(", ")}` : "");
  };
  const eat = () => {
    const into = scene.current?.feed() ?? [];
    setPressed(MEAL);
    setCaption(into.length ? `Food goes to what you trained last: ${into.map(plain).join(", ")}` : "");
  };

  const ask = useCallback(async (said: string, before: Trace[] = [], heardSample = false) => {
    setBusy("Thinking");
    setProblem("");
    try {
      const a = await coach(said, role);
      setAnswer({ ...a, asked: said, sample: a.sample || heardSample, trace: [...before, ...a.trace] });
      if (a.kind === "danger") { scene.current?.rest(); setPressed(""); setCaption(""); }
      if (a.kind === "reply" && a.muscles?.length) { scene.current?.light(a.muscles); setPressed(""); setCaption(""); }
      player.current?.pause();
      if (a.kind === "reply" && a.audio) {
        player.current = new Audio(`data:${a.audio.mime};base64,${a.audio.base64}`);
        void player.current.play().catch(() => {}); // the Play button is there if the browser says no
      } else player.current = null;
    } catch (e) {
      setAnswer(null);
      setProblem(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy("");
    }
  }, [role]);

  const onClip = useCallback(async (clip: Blob) => {
    setBusy("Listening back");
    setProblem("");
    try {
      const h = await listen(clip);
      if (!h.text.trim()) { setBusy(""); setProblem("No words were heard. Try again, a little closer."); return; }
      setText(h.text);
      await ask(h.text, h.trace, h.sample);
    } catch (e) {
      setBusy("");
      setProblem(e instanceof Error ? e.message : "Something went wrong. Try again.");
    }
  }, [ask]);
  const mic = useMic(onClip, setProblem);

  useEffect(() => { if (answer || problem) said.current?.scrollIntoView({ block: "nearest" }); }, [answer, problem]);
  const sampleMode = samples !== null;
  const danger = answer?.kind === "danger" && !busy && !problem;

  const send = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() && !busy) void ask(text.trim());
  };

  return (
    <section className="hero">
      <div className="stage" aria-hidden={!noPicture}>
        <canvas ref={canvas} />
        {noPicture && <p className="no-picture">{noPicture}</p>}
      </div>

      <div className="words">
        <h1><span lang="hi">रेशा</span> <span className="latin">Resha</span></h1>
        <p className="line">Your body is the dashboard. See what training, food and sleep do to it.</p>

        <form className="talk" onSubmit={send}>
          <label htmlFor="say">Tell your coach what you did or how you feel</label>
          <textarea id="say" rows={2} maxLength={600} value={text} placeholder={sampleMode ? "Pick a sample line below" : "Aaj leg day kiya, but slept only four hours"} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
          <div className="talk-row">
            <button type="button" className={`hold ${mic.state}`} disabled={!!busy || sampleMode} aria-describedby={sampleMode ? "no-mic" : undefined}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); void mic.start(); }} onPointerUp={mic.stop} onPointerCancel={mic.stop}
              onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); void mic.start(); } }}
              onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") mic.stop(); }} onBlur={mic.stop} onContextMenu={(e) => e.preventDefault()}>
              <i aria-hidden />{mic.state === "on" ? "Let go to send" : mic.state === "asking" ? "Allow the mic" : "Hold to talk"}
            </button>
            <select aria-label="Which coach answers" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {ROLES.map((r) => <option key={r.name} value={r.id}>{r.name}</option>)}
            </select>
            <button type="submit" className="send" disabled={!text.trim() || !!busy}>Ask</button>
          </div>
          {sampleMode && <p id="no-mic" className="no-mic">The mic needs the live coach, which is off here.</p>}
        </form>

        {samples && !danger && (
          <div className="samples">
            <p id="samples">These lines have saved answers:</p>
            <ul aria-labelledby="samples">
              {samples.map((s) => <li key={s}><button type="button" disabled={!!busy} onClick={() => { setText(s); void ask(s); }}>{s}</button></li>)}
            </ul>
          </div>
        )}

        <div className="answer" aria-live="polite" ref={said}>
          {busy && <p className="busy">{busy}…</p>}
          {!busy && problem && <p className="problem">{problem}</p>}
          {danger && answer && (
            <div className="danger">
              <p>{answer.reply}</p>
              {(answer.helplines?.length ? answer.helplines : [{ name: "Tele-MANAS", number: "14416" }, { name: "Emergency", number: "112" }]).map((h) => (
                <a key={h.number} href={`tel:${h.number}`}><strong>{h.number}</strong> {h.name}</a>
              ))}
            </div>
          )}
          {!busy && !problem && answer && answer.kind !== "danger" && (
            <>
              <p className="reply">{answer.kind === "reply" && <><b className={answer.sample ? "tag" : "tag live"}>{answer.sample ? "Sample" : "Live"}</b>{" "}</>}{answer.reply}</p>
              {answer.kind === "unavailable" && !!answer.helplines?.length && (
                <p className="lines">{answer.helplines.map((h) => <a key={h.number} href={`tel:${h.number}`}>{h.name}: {h.number}</a>)}</p>
              )}
              {answer.audio && <button type="button" className="again" onClick={() => { const p = player.current; if (p) { p.currentTime = 0; void p.play(); } }}>Play it again</button>}
              <TraceList trace={answer.trace} />
            </>
          )}
        </div>
      </div>

      {!danger && (
        <div className="try">
          <p id="try">Try the body. This is a preview and nothing is saved.</p>
          <div className="chips" role="group" aria-labelledby="try">
            {MOVES.map((m) => <button key={m.name} type="button" aria-pressed={pressed === m.name} onClick={() => show(m.name, m.groups)}>{m.name}</button>)}
            <button type="button" className="food" aria-pressed={pressed === MEAL} onClick={eat}>{MEAL}</button>
          </div>
          <p className="caption" aria-live="polite">{caption}</p>
        </div>
      )}
    </section>
  );
}

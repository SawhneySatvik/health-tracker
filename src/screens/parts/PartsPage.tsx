"use client";
// For us, not for people using the app: its labels are in English only and are not in content/words.
import { useCallback, useEffect, useRef, useState } from "react";
import { FILMED, useField } from "@/field";
import { Coach, type CoachMic, type CoachState } from "../coach";
import { useWords } from "../shell/words";
import { Button, Cells, Guess, Icon, ICON_NAMES, IconButton, LightSwitch, Mark, Realms, Tabs, Unsent, Week, WhyThis, type Beats, type Cell } from "./index";
import css from "./page.module.css";

const COLOURS = ["page", "ink", "soft", "line", "lift", "lit", "stop", "rest", "open"];
const TYPE = [["headline", "Headline"], ["realm", "Realm word"], ["title", "Title"], ["coach", "The coach’s line"], ["text", "Text"], ["small", "Smallest"]];
const STATES: CoachState[] = ["arriving", "listening", "thinking", "speaking", "showing", "danger", "leaving"];
const WEEKS: Beats[] = [["done", "done", "rest", "done", "open", "open", "open"], ["done", "done", "done", "done", "rest", "done", "rest"], ["open", "open", "open", "open", "open", "open", "open"]];
const HELLO = ["नमस्ते, एक बैठक मेरे साथ।", "চলো, একটা স্কোয়াট।", "வாங்க, ஒரு ஸ்குவாட்.", "రండి, ఒక స్క్వాట్.", "चला, एक स्क्वॉट.", "ચાલો, એક સ્ક્વૉટ.", "ಬನ್ನಿ, ಒಂದು ಸ್ಕ್ವಾಟ್.", "വരൂ, ഒരു സ്ക്വാട്ട്.", "ਚਲੋ, ਇੱਕ ਸਕੁਐਟ।", "ଆସନ୍ତୁ, ଗୋଟିଏ ସ୍କ୍ୱାଟ୍।"];
const wave: Cell = (x, y, t) => [Math.abs(y - 3) <= 3 * Math.abs(Math.sin(x * 0.7 + t * 4) * Math.sin(x * 0.23 - t * 2)) ? 1 : 0.1, true];

export function PartsPage() {
  const field = useField(), { say } = useWords();
  const [realm, setRealm] = useState("move"), [tab, setTab] = useState("gym"), [coach, setCoach] = useState<CoachState>("away"), [mic, setMic] = useState<CoachMic>("on"), [loud, setLoud] = useState<number | undefined>(undefined);
  const words = useRef(new Map<string, HTMLElement>()), main = useRef<HTMLElement>(null);
  const wordRef = useCallback((id: string, el: HTMLElement | null) => { if (el) words.current.set(id, el); }, []);
  useEffect(() => {
    if (!field) return;
    void field.go("lake");
    field.keep(() => (field.tall ? 0 : (main.current?.getBoundingClientRect().right ?? 0) + 24));
    return () => field.keep(null);
  }, [field]);

  return (
    <>
      <main id="words" ref={main} className={css.page} inert={coach !== "away"} data-away={coach !== "away" || undefined}>
        <header><Mark /><LightSwitch /></header>
        <h1>Parts</h1>

        <h2>Colour</h2>
        <ul className={css.colours}>{COLOURS.map((c) => <li key={c}><i style={{ background: `var(--${c})` }} />{c}</li>)}</ul>

        <h2>Type</h2>
        {TYPE.map(([size, name]) => <p key={size} className={css.type} style={{ fontSize: `var(--${size})` }}>{name}</p>)}
        <ul className={css.hello}>{HELLO.map((line) => <li key={line}>{line}</li>)}</ul>

        <h2>Buttons</h2>
        <div className={css.row}><Button main>Main</Button><Button>Second</Button><Button small>Small</Button><Button disabled>Off</Button><IconButton icon="mic" name="Talk" /><IconButton icon="mic" name="Talk" round live /></div>

        <h2>Realm words</h2>
        <Realms label="Realms" realms={["move", "food", "mind", "health"].map((id) => ({ id, name: say(`home.${id as "move"}`) }))} chosen={realm} onChoose={setRealm} wordRef={wordRef} />
        <Tabs tabs={[{ id: "gym", name: "Gym" }, { id: "yoga", name: "Yoga" }, { id: "walk", name: "Walk" }]} chosen={tab} onChoose={setTab} />

        <h2>Week</h2>
        <div className={css.row}>{WEEKS.map((beats, i) => <Week key={i} beats={beats} size={[14, 20, 30][i]} />)}</div>

        <h2>Marks</h2>
        <div className={css.row}><span>1 katori dal</span><Guess thing="1 katori dal" /><Unsent /></div>
        <WhyThis reasons={["Yesterday you did 12 sets for your legs.", "Muscles that worked hard rest for a day."]} />

        <h2>Icons</h2>
        <ul className={css.icons}>{ICON_NAMES.map((name) => <li key={name}><Icon name={name} size={36} />{name}</li>)}</ul>

        <h2>Cells</h2>
        <Cells columns={40} rows={7} size={4} gap={2} cell={wave} moving />

        <h2>Places</h2>
        <div className={css.row}>{FILMED.map((p) => <Button small key={p} onClick={() => void field?.go(p)}>{p}</Button>)}<Button small onClick={() => void field?.go(null)}>none</Button></div>

        <h2>The coach</h2>
        <div className={css.row}><Button main onClick={() => setCoach("arriving")}>Bring the coach</Button></div>
      </main>

      <Coach
        state={coach} level={loud} mic={mic} note="Parts" heard="“My left knee feels odd when I go down.”"
        reply={coach === "danger" ? "Stop now and sit down. Call for help, and tell someone near you." : "Then we go only half way today. Push your hips back first, and let the knee follow your toes."}
        did="Half speed" calls={[{ name: "Emergency", number: "112" }, { name: "Tele-MANAS", number: "14416" }]}
        tries={STATES.map((s) => ({ id: s, name: s }))} from={() => [...words.current.values()]}
        body={() => ({ x: innerWidth * 0.6, y: innerHeight * 0.2, w: innerWidth * 0.2, h: innerHeight * 0.5 })}
        onArrived={() => setCoach("listening")} onLeft={() => setCoach("away")} onClose={() => setCoach("leaving")}
        onTry={(id) => setCoach(id as CoachState)} onMic={() => setMic(mic === "on" ? "off" : "on")}
        onSend={(text) => { const n = Number(text); if (n >= 0 && n <= 1) setLoud(n); else setMic(text === "none" ? "none" : "on"); }}
      />
    </>
  );
}

/** Every claim the build page makes about the system lives here, so it can be corrected in one place. */

export const PATH = [
  { step: "You speak", who: "Your browser", what: "Up to 28 seconds, in any mix of languages. Typing works too." },
  { step: "Listen", who: "Saaras", what: "Speech becomes text, and the language is noticed." },
  { step: "Check", who: "Word list, then Prism", what: "A list of plain warning words, then Prism. If there is danger, or the check cannot answer, no coach speaks." },
  { step: "Coach", who: "Sarvam 105B", what: "105B writes the short reply. The muscles come from a plain table in our code, not from a model." },
  { step: "Speak", who: "Bulbul", what: "The reply is said aloud while the body lights up." },
];

export const ROUTER = [
  { name: "Tasks, not models", what: "The app asks for hear, check_safety, coach_reply or speak. One table says which product, model, time limit and backup each one uses. No other file knows a model name." },
  { name: "Rate limits", what: "One token bucket for each account limit. What it holds, plus what it refills in a minute, stays at 80% of Sarvam’s limit." },
  { name: "Retries", what: "Busy, down or timed out: wait, with some randomness, and try again. A Retry-After header is obeyed. A bad request or a bad key is never retried." },
  { name: "Backups", what: "If a model fails, a call moves only to one that can do the same job. Each switch is written down." },
  { name: "Circuit breaker", what: "After repeated failures a product is left alone for a while, so one outage doesn’t freeze the app." },
  { name: "Credit ledger", what: "Every call is priced. Live calls stop at 800 of the 1,000 hackathon credits." },
  { name: "Cache", what: "Asking for the same speech or translation twice costs nothing the second time." },
  { name: "Quiet logs", what: "Task, model, time, cost and request id. Never what you said, and never your voice." },
];

export const TREE = [
  { path: "src/app/", what: "The pages, and the three addresses the browser may call: listen, coach and status." },
  { path: "src/components/", what: "Everything on screen that isn’t the body." },
  { path: "src/scene/", what: "The body: loading the points, moving them, lighting the muscles." },
  { path: "src/server/", what: "The path of a sentence, from words to a spoken reply." },
  { path: "packages/sarvam-router/", what: "The router. A package of its own that knows nothing about health." },
  { path: "scripts/", what: "Turns the open anatomy model into a cloud of points, scans for keys, and holds the live smoke test." },
  { path: "public/", what: "The finished cloud, and credits for where it came from." },
  { path: "docs/", what: "Architecture notes and drafts of posts." },
];

export const WORKS = [
  "A body of 108,000 points, with 22 groups that can be lit one by one.",
  "Four movements and one meal, as a preview you can press.",
  "Sample lines you can send to a coach, with the danger check first. The live path is built but has not run against Sarvam yet.",
  "A record beside each answer of which Sarvam product did what, with time and cost.",
];
export const NOT_YET = [
  "Live answers on this public site. It runs on marked samples.",
  "Nothing you say is remembered. There is no history, plan or account.",
  "The numbers behind recovery, protein and training load.",
  "The gym, ground, kitchen and mind scenes.",
  "Photos of meals, and the coaches settling a plan between them.",
  "Sync with a phone’s health app.",
];

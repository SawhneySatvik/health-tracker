/** Every language we will speak, by its own name. `ready` ones have their words in content/words. */
export const LANGUAGES = [
  { id: "en", name: "English", ready: true }, { id: "hi", name: "हिन्दी", ready: true }, { id: "bn", name: "বাংলা", ready: true },
  { id: "ta", name: "தமிழ்", ready: false }, { id: "te", name: "తెలుగు", ready: true }, { id: "mr", name: "मराठी", ready: false },
  { id: "gu", name: "ગુજરાતી", ready: false }, { id: "kn", name: "ಕನ್ನಡ", ready: false }, { id: "ml", name: "മലയാളം", ready: false },
  { id: "pa", name: "ਪੰਜਾਬੀ", ready: false }, { id: "od", name: "ଓଡ଼ିଆ", ready: false },
] as const;
export type LanguageId = (typeof LANGUAGES)[number]["id"];
/** The ones that are whole: the screens, the coach's lines and the movements. Turning `ready` on without the files stops the build. */
export type Taught = Extract<(typeof LANGUAGES)[number], { ready: true }>["id"];
export const TAUGHT = LANGUAGES.filter((l) => l.ready).map((l) => l.id) as Taught[];
export const taught = (l: string): l is Taught => (TAUGHT as string[]).includes(l);
/** This language if it is whole, or else English. */
export const orEnglish = (l: string): Taught => (taught(l) ? l : "en");

/** Written and checked by Sarvam's models, and not yet read by a person who speaks it. The app says so. */
export const byModels = (id: LanguageId) => id !== "en" && id !== "hi";

/** What a browser calls each one. We write Odia as "od", the web writes "or". */
export const webName = (id: LanguageId) => (id === "od" ? "or" : id);
/** The language on the page right now. */
export const shownNow = (): Taught => { const l = typeof document === "undefined" ? "en" : document.documentElement.lang; return orEnglish(l === "or" ? "od" : l); };
/** For dates and times: the language's own names for days and months, with the digits the rest of the page uses. */
export const dateName = (id: string) => `${webName(orEnglish(id))}-IN-u-nu-latn`;
/** Short names for days, to stand in a narrow column. Bengali's Thursday comes whole, so it gets the short form newspapers print. */
export const shortDays = (id: string) => { const days = new Intl.DateTimeFormat(dateName(id), { weekday: "short", timeZone: "UTC" }); return { format: (d: Date) => days.format(d).replace("বৃহস্পতি", "বৃহঃ") }; };

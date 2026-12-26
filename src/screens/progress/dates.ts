import { dateName } from "../shell/languages";
/** A date in words, in the language on screen. */
export const dayWords = (day: string, language: string, more: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) => new Intl.DateTimeFormat(dateName(language), { ...more, timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

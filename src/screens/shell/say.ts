// Lines and their blanks, for the browser and for our server alike.
import { orEnglish, type Taught } from "./languages";

/** "{done} of 7" with its blanks filled in. */
export const fill = (text: string, blanks: Record<string, string | number> = {}) => text.replace(/\{(\w+)\}/g, (whole, name: string) => String(blanks[name] ?? whole));

/** The words of one new part, each line in all ten languages: `content/words/new`. They are loaded with the page that shows them. */
export type Table = Record<string, Record<Taught, string>>;
export type SayMore<T extends Table> = (key: keyof T & string, blanks?: Record<string, string | number>) => string;

/** One line, outside a component. */
export const sayIn = <T extends Table>(table: T, language: string): SayMore<T> => (key, blanks) => fill(table[key][orEnglish(language)] || table[key].en, blanks);

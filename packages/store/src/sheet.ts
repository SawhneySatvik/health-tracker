import type { Rows } from "./sender.ts";

/** A value the way a person would write it: "dish: dal, how_much: 1 bowl; dish: rice, how_much: half a bowl". */
function plain(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (Array.isArray(v)) return v.map(plain).join(v.some((x) => typeof x === "object") ? "; " : ", ");
  return typeof v === "object" ? Object.entries(v).map(([k, x]) => `${k}: ${plain(x)}`).join(", ") : String(v);
}
/** Text that starts like a formula is run by spreadsheets, so it gets a quote in front. */
const cell = (v: unknown) => {
  const text = typeof v !== "number" && /^[=+\-@\t\r]/.test(plain(v)) ? `'${plain(v)}` : plain(v);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** For machines more than for people, so they come last. */
const LAST = ["id", "person_id", "replaces", "gone", "made_at", "server_at"];

/** One file that any spreadsheet opens: each table under its own name and headings, the logs first. */
export function toSheet(tables: Rows): string {
  const names = Object.keys(tables).filter((t) => tables[t].length).sort((a, b) => Number(b === "entries") - Number(a === "entries") || a.localeCompare(b));
  const parts = names.map((name) => {
    const rows = tables[name], heads = [...new Set(rows.flatMap((r) => Object.keys(r)))].sort((a, b) => LAST.indexOf(a) - LAST.indexOf(b));
    return [name, heads.map(cell).join(), ...rows.map((r) => heads.map((h) => cell(r[h])).join())].join("\r\n");
  });
  // The mark in front tells Excel the letters are Unicode. Without it, Hindi turns to noise.
  return `\uFEFF${parts.join("\r\n\r\n")}\r\n`;
}

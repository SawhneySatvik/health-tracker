import { plain } from "@taal/rules";

/** True when what was heard is only the coach's own voice coming back through the microphone. */
export function isEcho(heard: string, saying: string): boolean {
  const said = plain(saying), words = plain(heard);
  if (words.length < 3 || said.length < 3) return false;
  const left = [...said];
  const same = words.filter((w) => { const i = left.indexOf(w); if (i < 0) return false; left.splice(i, 1); return true; }).length;
  return same / words.length >= 0.75;
}

/**
 * For danger words the bar is much higher: a long run of the coach's own line, word for word.
 * The coach asks "is it a sharp pain, or hard work?"; a person answers "a sharp pain".
 */
export function isOwnLine(heard: string, saying: string): boolean {
  const words = plain(heard);
  return words.length >= 6 && ` ${plain(saying).join(" ")} `.includes(` ${words.join(" ")} `);
}

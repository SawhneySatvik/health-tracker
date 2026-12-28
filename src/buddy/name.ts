// The one thing somebody can type that the other one reads. No checker in here, because a friend's light page brings it along.

/** Two words and twenty letters hold a first name and one more, and no letter to anybody. */
export const NAME_WORDS = 2, NAME_LETTERS = 20;
/** As the database counts it, and the field: signs under and over a letter count there, and in our scripts there can be two for each. */
export const NAME_MOST = 60;
/** No script puts more than this on one letter. */
const MARKS = 4;

/** What is kept of a name: letters of any script, their marks, a hyphen, an apostrophe or a dot. Use it in the field too, so that nobody is surprised. A letter is never cut off from its marks. */
export function plainName(text: string): string {
  const words = text.normalize("NFC").replace(/\s+/g, " ").replace(/[\u2018\u2019\u02BC`\u00B4]/g, "'").replace(/[^\p{L}\p{M} .'-]|[\uFE00-\uFE0F\u20D0-\u20FF]/gu, "").split(" ").filter((w) => /\p{L}/u.test(w));
  let kept = "", letters = 0, marks = 0;
  for (const c of words.slice(0, NAME_WORDS).join(" ")) {
    if (/\p{M}/u.test(c)) { if (++marks > MARKS) continue; }
    else { marks = 0; if (/\p{L}/u.test(c) && ++letters > NAME_LETTERS) break; }
    if (kept.length + c.length > NAME_MOST) break;
    kept += c;
  }
  return kept.trim();
}

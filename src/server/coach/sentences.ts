import "server-only";

const END = /[.!?।॥…]+["”')]*\s+|\n+/;
/** What the coach may never claim: that it can see them, or knows how they are doing. */
const SEES = /\b(i (can )?see|i'?m watching|looks? (good|great|perfect)|you'?re (doing (great|well|perfect)|at the bottom|too (low|high|fast)))\b|दिख(ा|ाई)? रह[ाे] (है|हैं|हूँ)|देख रह[ाी] हूँ/i;

/** Text ready to be spoken: no marks, no lists, no emoji. */
export const clean = (s: string) => s.replace(/(?<=[a-z])_(?=[a-z])/gi, " ").replace(/[*_#`>[\]{}|]/g, "").replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1-$2").replace(/\s*[\u2013\u2014]\s*/g, ", ").replace(/\p{Extended_Pictographic}|\ufe0f/gu, "").replace(/\s+/g, " ").trim();
export const honest = (s: string) => !SEES.test(s);

/** Cuts a stream of text into sentences, each as soon as it is whole. At most `most` of them. */
export class Sentences {
  private left = ""; private given = 0;
  constructor(private most = 3) {}
  add(text: string): string[] {
    this.left += text;
    const out: string[] = [];
    for (let m = END.exec(this.left); m; m = END.exec(this.left)) { out.push(this.left.slice(0, m.index + m[0].length)); this.left = this.left.slice(m.index + m[0].length); }
    return this.give(out);
  }
  end(): string[] { const last = this.left; this.left = ""; return this.give([last]); }
  private give(all: string[]) { const out = all.map(clean).filter(Boolean).filter(honest).slice(0, this.most - this.given); this.given += out.length; return out; }
}

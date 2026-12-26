import { readBytes, type Answer } from "./http.ts";

/**
 * Reads server-sent events and gives the data of each one. A network piece can end anywhere: inside a line,
 * between the two halves of a line ending, or inside a letter.
 */
export async function* readEvents(a: Answer): AsyncGenerator<string> {
  const letters = new TextDecoder();
  let rest = "", data: string[] = [];
  const line = (text: string): string | undefined => {
    if (text === "") { const whole = data.join("\n"); data = []; return whole || undefined; }
    if (text.startsWith("data:")) data.push(text.slice(text[5] === " " ? 6 : 5));
    return undefined;
  };
  for await (const bytes of readBytes(a)) {
    rest += letters.decode(bytes, { stream: true });
    for (let m = /\r\n|\n|\r(?!$)/.exec(rest); m; m = /\r\n|\n|\r(?!$)/.exec(rest)) {
      const event = line(rest.slice(0, m.index));
      rest = rest.slice(m.index + m[0].length);
      if (event) yield event;
    }
  }
  // The last event may come without its empty line.
  line((rest + letters.decode()).replace(/\r$/, ""));
  const event = line("");
  if (event) yield event;
}

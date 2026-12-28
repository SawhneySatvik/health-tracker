// A stand-in for a telephone, on this Mac only. It rings nobody. It picks up or doesn't, answers with the lines it was given, and keeps what was said to it.
import { createServer } from "node:http";

/** `answers`: for each call that comes, what the person does. `null` lets it ring. A line is { words } or { key }, and "break" cuts the wire. */
export async function phone(port = 3396) {
  const calls = new Map(); let answers = [];
  const server = createServer(async (req, res) => {
    let body = ""; for await (const c of req) body += c; const { call, say, end, ...more } = JSON.parse(body);
    const c = calls.get(call) ?? { say: [], more: [], ends: 0, plays: answers.length > 1 ? answers.shift() : answers.length ? answers[0] : [], n: 0 }; calls.set(call, c);
    c.say.push(...say); c.more.push(...Object.keys(more)); if (end) c.ends++;
    const h = c.plays === null ? { answered: false } : end ? {} : c.plays[c.n++] ?? {};
    if (h === "break") return req.socket.destroy(); res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(h));
  });
  await new Promise((ok) => server.listen(port, "127.0.0.1", ok));
  return { calls: () => [...calls.values()], plays: (...a) => { answers = a; calls.clear(); }, close: () => new Promise((ok) => { server.close(ok); server.closeAllConnections(); }) };
}

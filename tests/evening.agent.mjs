// A stand-in for Sarvam's voice agent: it gives out a signed address and then talks the package's own messages over a real websocket.
// It listens to the sound the page sends, so an answer comes only after someone really spoke. It costs nothing and knows nothing.
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";

export const STANDIN_KEY = "standin-agent-key";
const RATE = 16_000, now = () => Date.now(), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** One note, so that a machine can tell from the speaker which sentence of the agent is playing. */
export function note(hz, seconds) {
  const all = Buffer.alloc(Math.round(RATE * seconds) * 2);
  for (let i = 0; i < all.length / 2; i++) all.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / RATE) * 9_000), i * 2);
  return all;
}

/** Just enough of a websocket: words both ways, closing, and nothing else. */
function open(req, socket) {
  const key = createHash("sha1").update(`${req.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n\r\n`);
  const line = { closed: false, onText: () => {}, onClose: () => {} };
  const frame = (kind, body) => { const n = body.length, head = n < 126 ? Buffer.from([0x80 | kind, n]) : n < 65_536 ? Buffer.from([0x80 | kind, 126, n >> 8, n & 255]) : (() => { const h = Buffer.alloc(10); h[0] = 0x80 | kind; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); return h; })(); return Buffer.concat([head, body]); };
  const over = () => { if (!line.closed) { line.closed = true; line.onClose(); } };
  line.send = (o) => { if (!line.closed) socket.write(frame(1, Buffer.from(JSON.stringify(o)))); };
  line.close = () => { if (!line.closed) { socket.write(frame(8, Buffer.from([3, 232]))); socket.end(); over(); } };
  line.cut = () => { socket.destroy(); over(); };
  let left = Buffer.alloc(0), parts = [];
  socket.on("data", (d) => {
    left = Buffer.concat([left, d]);
    for (;;) {
      if (left.length < 2) return;
      let n = left[1] & 127, at = 2;
      if (n === 126) { if (left.length < 4) return; n = left.readUInt16BE(2); at = 4; } else if (n === 127) { if (left.length < 10) return; n = Number(left.readBigUInt64BE(2)); at = 10; }
      if (left.length < at + 4 + n) return;
      const mask = left.subarray(at, at + 4), body = Buffer.from(left.subarray(at + 4, at + 4 + n)), kind = left[0] & 15, last = left[0] & 128; left = left.subarray(at + 4 + n);
      for (let i = 0; i < n; i++) body[i] ^= mask[i % 4];
      if (kind === 8) { socket.end(); return over(); }
      if (kind === 9) { socket.write(frame(10, body)); continue; }
      if (kind > 2) continue;
      parts.push(body); if (last) { const text = Buffer.concat(parts).toString(); parts = []; line.onText(text); }
    }
  });
  socket.on("close", over); socket.on("error", over);
  return line;
}

/**
 * `talk(agent)` is what one agent does. It gets:
 *   connected(), say(hz, seconds, {completed}), heard() (waits until the person spoke and stopped), words(text, role), event(name), interrupt(), end(), line, sent[]
 */
export async function agentStandin({ port = 0, talk, refuse = () => null, files = /** @type {any} */ (null) }) {
  const seen = { asked: [], talks: [], open: new Set() }, tokens = new Set(), used = new Set();
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://x"), json = (code, body) => { res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*" }); res.end(JSON.stringify(body)); };
    if (req.method === "OPTIONS") return json(200, {});
    if (/\/orgs\/[^/]+\/workspaces\/[^/]+\/apps\/[^/]+\/url$/.test(url.pathname)) {
      seen.asked.push({ path: url.pathname, key: req.headers["x-api-key"], at: now() });
      const no = refuse(req); if (no) return json(no, { error: "no" });
      if (req.headers["x-api-key"] !== STANDIN_KEY) return json(401, { error: "key" });
      const token = randomUUID(); tokens.add(token);
      return json(200, { url: `ws://127.0.0.1:${server.address().port}/talk?token=${token}`, reference_id: `ref-${token.slice(0, 8)}` });
    }
    if (files?.(url.pathname, res)) return;
    json(404, {});
  });
  server.on("upgrade", (req, socket) => {
    const url = new URL(req.url, "http://x"), token = url.searchParams.get("token");
    // While the app runs without Sarvam, its router makes up the address itself, and each one begins like this.
    if (!tokens.delete(token) && !(token?.startsWith("sample-") && !used.has(token) && used.add(token))) { socket.end("HTTP/1.1 403 Forbidden\r\n\r\n"); return; }
    const line = open(req, socket), began = now(), sent = [], got = { start: null, sound: 0, params: Object.fromEntries(url.searchParams) };
    const tell = (type, more = {}) => { sent.push({ at: now(), type, ...(more.content !== undefined && { content: more.content, role: more.role }), ...(more.status && { status: more.status, hz: more.hz }) }); const { hz: _, ...rest } = more; line.send({ type, origin: "server", timestamp: now() / 1000, ...rest }); };
    // A very plain ear: loud for a while, then quiet for a while.
    let loud = 0, quiet = 0, speaking = false; const said = [], waiting = []; let started;
    const spoke = (e) => { said.push(e); while (waiting.length && said.length) waiting.shift()(said.shift()); };
    line.onText = (t) => {
      const m = JSON.parse(t);
      if (m.type === "client.action.interaction_start") { got.start = m; started?.(m); }
      if (m.type !== "client.media.audio_chunk") return;
      const b = Buffer.from(m.audio_base64, "base64"), ms = (b.length / 2 / m.sample_rate) * 1000; got.sound++; let sum = 0;
      for (let i = 0; i + 1 < b.length; i += 2) sum += b.readInt16LE(i) ** 2;
      if (Math.sqrt(sum / (b.length / 2)) > 300) { loud += ms; quiet = 0; } else quiet += ms;
      if (!speaking && loud > 90) { speaking = true; agent.onStart?.(); }
      if (speaking && quiet > 420) { speaking = false; loud = 0; spoke({ at: now() }); agent.onStop?.(); }
      if (!speaking && quiet > 420) loud = 0;
    };
    const agent = {
      line, sent, got, began,
      start: new Promise((ok) => { started = ok; }),
      connected: () => tell("server.action.interaction_connected", { interaction_id: "talk-1", reference_id: "ref" }),
      async say(hz, seconds, { completed = true, chunk = 0.2, pace = 0 } = {}) {
        for (let at = 0; at < seconds - 1e-6; at += chunk) { if (line.closed) return; tell("server.media.audio_chunk", { hz, status: "pending", format: "audio/wav", sample_rate: RATE, audio_base64: note(hz, Math.min(chunk, seconds - at)).toString("base64") }); if (pace) await wait(pace); }
        if (completed) tell("server.media.audio_chunk", { hz, status: "completed", format: "audio/wav", sample_rate: RATE, audio_base64: "" });
      },
      heard: () => new Promise((ok) => { if (said.length) ok(said.shift()); else waiting.push(ok); }),
      words: (content, role = "user") => tell("server.event.transcription", { role, content }),
      text: (text) => tell("server.media.text", { text }),
      event: (name) => tell(`server.event.${name}`),
      interrupt: () => tell("server.event.user_interrupt"),
      end: () => { tell("server.action.interaction_end"); },
      wait,
    };
    line.onClose = () => { agent.closedAt = now(); };
    seen.talks.push(agent);
    void agent.start.then(() => talk(agent)).catch((e) => { agent.failed = e; });
  });
  await new Promise((ok) => server.listen(port, "127.0.0.1", ok));
  const at = `http://127.0.0.1:${server.address().port}`;
  return { at, base: `${at}/api/app-runtime/`, seen, change: (next) => { talk = next; }, refuse: (next) => { refuse = next; }, close: () => { for (const t of seen.talks) t.line.cut(); server.close(); server.closeAllConnections?.(); } };
}

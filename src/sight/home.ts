/** The parts of a worker that could carry something away. Tests bring their own. */
interface Doors { fetch: typeof fetch; XMLHttpRequest?: { prototype: { open: (method: string, url: string | URL, ...rest: never[]) => void } }; navigator?: { sendBeacon?: unknown }; WebSocket?: unknown; EventSource?: unknown; WebTransport?: unknown; importScripts?: unknown }

/**
 * Shuts every way out of the worker that watches: files may be fetched from Taal itself, and nothing may be sent to anyone, not even to us.
 * The body finder tries to report its use to Google. A built page's own rules stop that too, but while we work there are no such rules.
 * It must run before the finder is loaded. `refused` hears where a request wanted to go.
 */
export function onlyHome(doors: Doors, home: string, refused: (where: string) => void) {
  const { fetch } = doors, no = (url: string) => { refused(new URL(url, home).host || url.slice(0, 40)); return new TypeError("Nothing leaves this device from here."); };
  const may = (url: string, method = "GET") => new URL(url, home).origin === home && /^get$/i.test(method);
  const shut = (on: object, name: string, value: unknown) => Object.defineProperty(on, name, { value, writable: false, configurable: false });
  shut(doors, "fetch", async (what: RequestInfo | URL, how?: RequestInit) => {
    const asked = what instanceof Request ? what : null, url = asked?.url ?? String(what);
    if (!may(url, how?.method ?? asked?.method)) throw no(url);
    return fetch.call(doors, what, how);
  });
  const old = doors.XMLHttpRequest?.prototype, open = old?.open;
  if (old && open) shut(old, "open", function (this: unknown, method: string, url: string | URL, ...rest: never[]) { if (!may(String(url), method)) throw no(String(url)); return open.call(this, method, url, ...rest); });
  if (doors.navigator && "sendBeacon" in doors.navigator) shut(doors.navigator, "sendBeacon", (url: string | URL) => { no(String(url)); return false; });
  // Our own parts are all in by now. The finder tries this first, and only when it is told so in just this way does it ask for its engine as a module, which it is.
  if ("importScripts" in doors) shut(doors, "importScripts", () => { throw new TypeError("Ask for it as a module."); });
  for (const name of ["WebSocket", "EventSource", "WebTransport"] as const) if (name in doors) shut(doors, name, undefined);
}

// Keeps Taal's own files on this device, so that it opens with no signal. It never keeps anything a person said, typed or logged:
// those are sent with POST, and only GET is looked at here. The person's record lives in the browser's own database.
const FILES = "taal-files-1", PAGES = "taal-pages-1", MOST = 2000;
/** Their names change when they change, so what is kept stays true. The coach's lines are among them: asking our server for one again would tell it what was just said to someone. */
const FOR_GOOD = /^\/_next\/static\/|^\/lines\/.*\.mp3$/;
/** Files of ours under a fixed name. The kept one is used, and a fresh one fetched behind it. Films are left out: without them the still picture stands. */
const OURS = /^\/(body|stage|places|fonts|lines|vad)\/.*(?<!\.mp4)$|^\/(icon|manifest)/;
/** What the pages read: the movements, the food words, and the coach's own lines. Fresh when there is signal. */
const READ = /^\/api\/(cards|food|lesson)\//, SPOKEN = /^\/api\/line\//;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith("taal-") && ![FILES, PAGES].includes(name)) await caches.delete(name);
  await self.clients.claim();
})()));

const good = (r) => r && r.status === 200 && r.type === "basic";
async function keep(name, key, answer) {
  if (!good(answer)) return;
  const box = await caches.open(name), copy = answer.clone();
  await box.put(key, copy);
  if (name !== FILES) return;
  const all = await box.keys();
  if (all.length > MOST) await Promise.all(all.slice(0, all.length - MOST).map((k) => box.delete(k)));
}
const kept = async (name, key) => (await caches.open(name)).match(key);

async function keptFirst(e, fresh) {
  const { request } = e, had = await kept(FILES, request.url);
  if (had && !fresh) return had;
  const asking = fetch(request).then((r) => { e.waitUntil(keep(FILES, request.url, r).catch(() => {})); return r; });
  if (!had) return asking;
  e.waitUntil(asking.catch(() => {}));
  return had;
}
async function freshFirst(e, name, key, patience) {
  const asking = fetch(e.request).then((r) => { e.waitUntil(keep(name, key, r).catch(() => {})); return r; });
  const had = await kept(name, key);
  if (!had) return asking;
  // One bar of signal is worse than none: after a while the kept page is shown.
  const slow = new Promise((done) => setTimeout(() => done(null), patience));
  return Promise.race([asking.catch(() => null), slow]).then((r) => { e.waitUntil(asking.catch(() => {})); return r ?? had; });
}

self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || request.headers.has("range")) return;
  if (request.mode === "navigate") return e.respondWith(freshFirst(e, PAGES, url.origin + url.pathname, 4000).catch(async () => (await kept(PAGES, `${url.origin}/home`)) ?? Response.error()));
  if (FOR_GOOD.test(url.pathname) || SPOKEN.test(url.pathname)) return e.respondWith(keptFirst(e, false));
  if (OURS.test(url.pathname)) return e.respondWith(keptFirst(e, true));
  if (READ.test(url.pathname)) return e.respondWith(freshFirst(e, FILES, request.url, 4000));
});

// The page says which files it needed before this was here, and which pages to have ready.
self.addEventListener("message", (e) => {
  const { files = [], pages = [] } = e.data ?? {}, here = self.location.origin;
  const ask = async (name, key, url) => { if (!(await kept(name, key))) await keep(name, key, await fetch(url)); };
  // A page's scripts name the files they fetch only when something is pressed. With no signal that is too late, so those are kept too.
  const seen = new Set(), code = async (path) => {
    if (seen.has(path)) return; seen.add(path);
    await ask(FILES, here + path, path).catch(() => {});
    if (!path.endsWith(".js")) return;
    const text = await (await kept(FILES, here + path))?.text();
    for (const [f] of (text ?? "").matchAll(/static\/chunks\/[\w.~-]+\.(?:js|css)/g)) await code(`/_next/${f}`);
  };
  e.waitUntil((async () => {
    for (const f of files) { const u = new URL(f, here); if (u.origin === here && (FOR_GOOD.test(u.pathname) || OURS.test(u.pathname) || READ.test(u.pathname))) await ask(FILES, u.href, u.href).catch(() => {}); }
    for (const p of pages) {
      const u = new URL(p, here);
      const r = await fetch(u.href).catch(() => null); if (!good(r)) continue;
      const text = await r.clone().text(); await keep(PAGES, u.href, r);
      for (const [, f] of text.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) await code(f.replaceAll("&amp;", "&"));
    }
  })());
});

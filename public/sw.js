// Keeps Taal's own files on this device, so that it opens with no signal. It never keeps anything a person said, typed or logged:
// those are sent with POST, and only GET is looked at here. The person's record lives in the browser's own database.
const FILES = "taal-files-1", PAGES = "taal-pages-1", QUIET = "taal-quiet-1", MOST = 2000;
/** Their names change when they change, so what is kept stays true. The coach's lines are among them: asking our server for one again would tell it what was just said to someone. */
const FOR_GOOD = /^\/_next\/static\/|^\/lines\/.*\.mp3$/;
/** Files of ours under a fixed name. The kept one is used, and a fresh one fetched behind it. Films are left out: without them the still picture stands. */
const OURS = /^\/(body|stage|places|food|fonts|lines|vad|sight)\/.*(?<!\.mp4)$|^\/(icon|manifest)/;
/** What the pages read: the movements, the food words, and the coach's own lines. Fresh when there is signal. */
const READ = /^\/api\/(cards|food|lesson)\//, SPOKEN = /^\/api\/line\//;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith("taal-") && ![FILES, PAGES, QUIET].includes(name)) await caches.delete(name);
  await self.clients.claim();
})()));

const good = (r) => r && r.status === 200 && r.type === "basic";
async function keep(name, key, answer) {
  if (!good(answer)) return;
  // Copied before anything is waited for: once the page has read its answer, there is nothing left to copy.
  const copy = answer.clone(), box = await caches.open(name);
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
  // The camera's helper reads how to start from the end of its own address, after the "#". An answer from here would lose that, so the browser fetches it by itself.
  if (request.destination === "worker") return;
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

// A notification. Our server made the words, in the reader's language. A browser that gets one must show something, so a broken one says only our name.
// One that waited at the push service can come after a danger sign, when our server can't take it back any more. Then it says only our name as well, without a sound, and nothing about why.
const quietNow = async () => { try { return await (await kept(QUIET, "/quiet"))?.json() ?? {}; } catch { return {}; } };
self.addEventListener("push", (e) => {
  let n = {}; try { n = e.data.json(); } catch { /* shown as below */ }
  const { title = "Taal", body = "", tag: whole = "taal", url = "/home", language = "en" } = n ?? {}, tag = String(whole).replace(/\.moves$/, "");
  // One with the same tag takes the place of the one before, and still makes itself heard.
  const look = { lang: language === "od" ? "or" : language, icon: "/icon-192.png", badge: "/icon-192.png" }, ahead = (t) => Boolean(t) && Date.parse(t) > Date.now();
  e.waitUntil(quietNow().then(({ until, moving }) => {
    // Medicines keep their time. `.moves`: it is about moving, and the quiet for that can last longer.
    const still = tag !== "taal-medicine" && (ahead(until) || (tag !== whole && ahead(moving)));
    return still ? self.registration.showNotification("Taal", { ...look, body: "", tag: "taal", silent: true, data: { url: String(url).startsWith("/with") ? "/with" : "/home" } }) : self.registration.showNotification(title, { ...look, body, tag, renotify: true, data: { url } });
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  // Only ever a page of ours.
  let to = new URL("/home", self.location.origin); try { const u = new URL(e.notification.data?.url ?? "/home", self.location.origin); if (u.origin === self.location.origin) to = u; } catch { /* home */ }
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true }), there = open.find((c) => new URL(c.url).pathname === to.pathname);
    if (there) return there.focus();
    // Not in the place of a page that is open: somebody may be in the middle of a workout.
    return self.clients.openWindow(to.href);
  })());
});

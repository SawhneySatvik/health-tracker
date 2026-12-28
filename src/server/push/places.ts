import "server-only";

/** The push services of Chrome and the browsers built on it, Firefox, Edge on Windows, and Apple. Nobody else gets a call from our server. */
const SERVICES = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)+push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com|([a-z0-9-]+\.)+push\.apple\.com)$/;
/** Only for tests on this Mac: a stand-in for a push service. Never on Vercel, and only in sample mode. */
const standIn = () => { const { TAAL_TEST_PUSH_AT: at, TAAL_MODE, VERCEL } = process.env; if (!at || VERCEL || TAAL_MODE !== "sample") return null; try { const u = new URL(at); return u.hostname === "127.0.0.1" ? u.origin : null; } catch { return null; } };

/** True for an address at a push service we know. Asked when it comes in, and once more before each sending, because whoever is signed in can also write to the database's own door. */
export function isPlace(endpoint: string): boolean {
  let u; try { u = new URL(endpoint); } catch { return false; }
  if (u.username || u.password) return false;
  return (u.protocol === "https:" && !u.port && SERVICES.test(u.hostname)) || u.origin === standIn();
}

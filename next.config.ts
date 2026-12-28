import type { NextConfig } from "next";

/**
 * What a page may load and where it may send anything: only to Taal itself. If someone ever slipped a script in, it could not carry a person's record away.
 * Next puts small scripts of its own into each page, and the hearing model needs WebAssembly. Not while building: the development server needs more.
 */
const only = (reach: string) => ["default-src 'self'", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:", "media-src 'self' blob:", "worker-src 'self' blob:", `connect-src 'self' blob: data:${reach}`, "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"].join("; ");
const built = (reach = "") => (process.env.NODE_ENV === "production" ? [{ key: "Content-Security-Policy", value: only(reach) }] : []);
/** On the evening page the browser talks to Sarvam's voice agent itself. While we work without Sarvam, a stand-in on this computer plays the agent. */
const AGENT = ` wss://*.sarvam.ai${process.env.TAAL_MODE === "sample" && !process.env.VERCEL ? " ws://127.0.0.1:3325" : ""}`;

const config: NextConfig = {
  transpilePackages: ["@taal/sarvam-router", "@taal/cards", "@taal/body", "@taal/rules", "@taal/store"],
  poweredByHeader: false,
  // Only a setting with a value lets the builder leave the story out. Without one, a build with the story off would still carry its styles.
  env: { NEXT_PUBLIC_TAAL_STORY: process.env.NEXT_PUBLIC_TAAL_STORY ?? "off" },
  // Nobody may show Taal inside their own page, and only Taal's own pages may ask for the microphone or the camera.
  headers: async () => [
    { source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, { key: "Permissions-Policy", value: "microphone=(self), camera=(self), geolocation=()" }, ...built()] },
    // It comes after the one above, so it takes its place.
    ...(built().length ? [{ source: "/evening", headers: built(AGENT) }] : []),
    // Their names change when they change.
    { source: "/lines/:language/:file(.*\\.mp3)", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    // The browser always looks for a newer one.
    { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" }] },
  ],
  // These read the movement cards from disk while they run, so the files go along with them.
  outputFileTracingIncludes: Object.fromEntries(["/api/turn", "/api/line/*", "/api/home", "/api/mcp", "/api/buddy", "/api/buddy/with"].map((r) => [r, ["./content/moves/*", "./content/breaths/*", "./content/approved.json"]])),
};

export default config;

import type { NextConfig } from "next";

/**
 * What a page may load and where it may send anything: only to Taal itself. If someone ever slipped a script in, it could not carry a person's record away.
 * Next puts small scripts of its own into each page, and the hearing model needs WebAssembly. Not while building: the development server needs more.
 */
const ONLY_US = ["default-src 'self'", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:", "media-src 'self' blob:", "worker-src 'self' blob:", "connect-src 'self' blob: data:", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"].join("; ");
const built = process.env.NODE_ENV === "production" ? [{ key: "Content-Security-Policy", value: ONLY_US }] : [];

const config: NextConfig = {
  transpilePackages: ["@taal/sarvam-router", "@taal/cards", "@taal/body", "@taal/rules", "@taal/store"],
  poweredByHeader: false,
  // Nobody may show Taal inside their own page, and only Taal's own pages may ask for the microphone or the camera.
  headers: async () => [
    { source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, { key: "Permissions-Policy", value: "microphone=(self), camera=(self), geolocation=()" }, ...built] },
    // Their names change when they change.
    { source: "/lines/:language/:file(.*\\.mp3)", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    // The browser always looks for a newer one.
    { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" }] },
  ],
  // These read the movement cards from disk while they run, so the files go along with them.
  outputFileTracingIncludes: Object.fromEntries(["/api/turn", "/api/line/*", "/api/home"].map((r) => [r, ["./content/moves/*", "./content/breaths/*", "./content/approved.json"]])),
};

export default config;

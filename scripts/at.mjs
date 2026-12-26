// Lets scripts use the app's own "@/…" paths. Loaded with --import.
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url);
registerHooks({ resolve: (name, context, next) => next(name.startsWith("@/") ? new URL(name.slice(2), src).href : name, context) });

import { readdirSync, readFileSync } from "node:fs";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { vi } from "vitest";

// Starting Postgres takes a second, and many times that on a busy machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

/**
 * A small stand-in for what Supabase puts in a new project: its sign-in table, its helpers and its three roles.
 * It also hands every new table and function to all of them, as Supabase does, so a rule that only works because a grant is missing shows up here.
 */
const SUPABASE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create schema auth; grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key, is_anonymous boolean not null default false);
  create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;`;

const folder = new URL("../../../supabase/migrations/", import.meta.url);
export const MIGRATIONS = readdirSync(folder).filter((f) => f.endsWith(".sql")).sort();
export const migrate = async (db: PGlite, files = MIGRATIONS) => { for (const f of files) await db.exec(readFileSync(new URL(f, folder), "utf8")); };

export const MEENA = "0198f1de-7c1a-7000-8000-00000000000a", ARJUN = "0198f1de-7c1a-7000-8000-00000000000b";

/** An empty database with every migration, and two people who have signed in. */
export async function database(files = MIGRATIONS) {
  const db = new PGlite();
  await db.exec(SUPABASE);
  await migrate(db, files);
  await db.query("insert into auth.users (id) values ($1), ($2)", [MEENA, ARJUN]);
  return db;
}

export type Who = { id: string | undefined; guest?: boolean } | "nobody" | "server";
/** Runs something the way the API would: as that person's role, with their sign-in. Undone at the end unless `keep` is given. */
export async function as<T>(db: PGlite, who: Who, run: (tx: Transaction) => Promise<T>, keep = false): Promise<T> {
  let out!: T;
  await db.transaction(async (tx) => {
    if (typeof who === "object") await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: who.id, role: "authenticated", is_anonymous: who.guest ?? false })]);
    await tx.exec(`set local role ${who === "nobody" ? "anon" : who === "server" ? "service_role" : "authenticated"}`);
    out = await run(tx);
    if (!keep) await tx.rollback();
  });
  return out;
}

/** The code Postgres refused with, or "ok". */
export const refusal = (p: Promise<unknown>) => p.then(() => "ok", (e: { code?: string }) => e.code ?? String(e));

let n = 0;
export const uuid = () => `0198f1de-7c1a-7000-9000-${String(++n).padStart(12, "0")}`;

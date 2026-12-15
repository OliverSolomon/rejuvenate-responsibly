import "server-only";

import { Pool, types, type PoolClient, type QueryResultRow } from "pg";

/**
 * One connection pool for everything that talks to Neon: the data store, file
 * storage and dashboard sign-in. The connection string is read from
 * NEON_DATABASE_URL (or DATABASE_URL), only ever on the server.
 */

let pool: Pool | null = null;

export function neonUrl(): string | undefined {
  return process.env.NEON_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim() || undefined;
}

export function neonConfigured(): boolean {
  return Boolean(neonUrl());
}

// timestamptz and timestamp come back as ISO strings, which is what the app (and
// the Supabase store it replaces) already deals in. numeric stays a string and
// the mappers convert it, as they do for Supabase.
const parseTimestamp = (v: string) => new Date(v).toISOString();
const parseTimestampNoZone = (v: string) => new Date(`${v}Z`).toISOString();

function db(): Pool {
  if (pool) return pool;
  const url = neonUrl();
  if (!url) throw new Error("Neon storage needs NEON_DATABASE_URL.");

  pool = new Pool({
    connectionString: url,
    // A small pool: Neon's pooler fans connections in, and a serverless
    // function should not hold many open.
    max: Number(process.env.RMI_PG_POOL_MAX) || 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    types: {
      getTypeParser: (oid: number, format?: "text" | "binary") => {
        if (oid === 1184) return parseTimestamp; // timestamptz
        if (oid === 1114) return parseTimestampNoZone; // timestamp
        return types.getTypeParser(oid, format as "text");
      },
    } as unknown as typeof types,
  });
  // An idle client dropping its connection must not take the process down.
  pool.on("error", (err) => console.error("[rmi:pg] idle client error", err.message));
  return pool;
}

export type Row = QueryResultRow;

export async function query<T extends Row = Row>(
  text: string,
  params: unknown[] = [],
): Promise<{ rows: T[]; rowCount: number }> {
  const result = await db().query<T>(text, params as never[]);
  return { rows: result.rows, rowCount: result.rowCount ?? result.rows.length };
}

/** Run several statements as one unit. Rolls back if the callback throws. */
export async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await db().connect();
  try {
    await client.query("begin");
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (err) {
    await client.query("rollback").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Postgres error codes the store reacts to. */
export const PG_UNIQUE_VIOLATION = "23505";
export const PG_FOREIGN_KEY_VIOLATION = "23503";

export function pgCode(err: unknown): string | undefined {
  return typeof err === "object" && err && "code" in err
    ? String((err as { code: unknown }).code)
    : undefined;
}

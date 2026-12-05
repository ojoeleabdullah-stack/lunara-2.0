import { mkdir } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { Pool, PoolClient } from "pg";
import { databaseSsl, databaseUrl } from "./config";
import { SCHEMA_SQL } from "./schema";

/**
 * The smallest database surface the application uses. Both PGlite and a real
 * Postgres pool/client implement it, so every query and transaction is written
 * once and works in local development and production.
 */
export interface DbExecutor {
  query<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: T[] }>;
}

type MaybeGlobal = typeof globalThis & {
  __lunaraDb?: Promise<DbExecutor>;
  __lunaraPglite?: Promise<PGlite>;
  __lunaraPool?: Promise<Pool>;
};

const globalForDb = globalThis as MaybeGlobal;

export type DatabaseDialect = "postgres" | "pglite";

export function databaseDialect(): DatabaseDialect {
  return databaseUrl() ? "postgres" : "pglite";
}

async function initPglite(): Promise<PGlite> {
  const location = process.env.PGLITE_PATH || "./.data/lunara";
  if (!location.startsWith("memory://")) {
    await mkdir(path.dirname(path.resolve(/* turbopackIgnore: true */ location)), {
      recursive: true,
    });
  }
  const db = new PGlite(location);
  await db.waitReady;
  await db.exec(SCHEMA_SQL);
  return db;
}

function getPglite(): Promise<PGlite> {
  if (!globalForDb.__lunaraPglite) {
    globalForDb.__lunaraPglite = initPglite().catch((error: unknown) => {
      globalForDb.__lunaraPglite = undefined;
      throw error;
    });
  }
  return globalForDb.__lunaraPglite;
}

async function initPostgres(): Promise<Pool> {
  const { Pool } = await import("pg");
  const pool = new Pool({
    connectionString: databaseUrl() ?? undefined,
    max: Number(process.env.DATABASE_POOL_MAX ?? 10) || 10,
    ssl: databaseSsl() ? { rejectUnauthorized: false } : undefined,
  });
  // Fail early with a useful message rather than on the first request.
  await pool.query("select 1");
  await pool.query(SCHEMA_SQL);
  return pool;
}

function getPool(): Promise<Pool> {
  if (!globalForDb.__lunaraPool) {
    globalForDb.__lunaraPool = initPostgres().catch((error: unknown) => {
      globalForDb.__lunaraPool = undefined;
      throw error;
    });
  }
  return globalForDb.__lunaraPool;
}

function poolExecutor(pool: Pool): DbExecutor {
  return {
    query: <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
      pool.query(sql, params).then((result) => ({ rows: result.rows as T[] })),
  };
}

function clientExecutor(client: PoolClient): DbExecutor {
  return {
    query: <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
      client.query(sql, params).then((result) => ({ rows: result.rows as T[] })),
  };
}

export async function getDb(): Promise<DbExecutor> {
  if (databaseUrl()) return poolExecutor(await getPool());
  return (await getPglite()) as unknown as DbExecutor;
}

/** Run a query against Postgres (managed in production, PGlite locally). */
export async function q<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const db = await getDb();
  const result = await db.query<T>(sql, params);
  return result.rows;
}

export async function one<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await q<T>(sql, params);
  return rows[0] ?? null;
}

/**
 * Run several statements atomically. On Postgres this takes a dedicated
 * connection and a real transaction; on PGlite it uses the embedded engine's
 * single-connection transaction.
 */
export async function tx<T>(fn: (db: DbExecutor) => Promise<T>): Promise<T> {
  if (databaseUrl()) {
    const pool = await getPool();
    const client = await pool.connect();
    try {
      await client.query("begin");
      const result = await fn(clientExecutor(client));
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  const db = await getPglite();
  return db.transaction(async (transaction) =>
    fn(transaction as unknown as DbExecutor),
  );
}

export async function pingDatabase(): Promise<{ ok: boolean; dialect: DatabaseDialect }> {
  const dialect = databaseDialect();
  try {
    await q("select 1");
    return { ok: true, dialect };
  } catch {
    return { ok: false, dialect };
  }
}

export async function uid(): Promise<string> {
  const row = await one<{ id: string }>("select gen_random_uuid()::text as id");
  return row!.id;
}

export function nowIso(): string {
  return new Date().toISOString();
}

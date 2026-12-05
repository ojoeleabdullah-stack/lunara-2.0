#!/usr/bin/env node
/**
 * Remove the seeded demo account and everything it owns.
 *
 * Safe to run more than once. Works against the local PGlite database or a
 * Postgres deployment when DATABASE_URL is set.
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";

const DEMO_PHONES = [
  "08000000000",
  "08000000001",
  "08000000002",
  "08000000003",
  "08000000004",
];
const DEMO_SLUGS = ["lekki-estate-cup-2026-demo", "yaba-community-league-demo"];
const DEMO_ORG = "LUNARA Demo League";
const DEMO_NAME = "Demo Organizer";

async function connect() {
  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    const { default: pg } = await import("pg");
    const client = new pg.Client({
      connectionString: url,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
    });
    await client.connect();
    return {
      query: (sql, params = []) => client.query(sql, params),
      end: () => client.end(),
      label: "Postgres",
    };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const location = process.env.PGLITE_PATH || "./.data/lunara";
  if (!location.startsWith("memory://")) {
    await mkdir(path.dirname(path.resolve(location)), { recursive: true });
  }
  const db = new PGlite(location);
  await db.waitReady;
  return {
    query: (sql, params = []) => db.query(sql, params),
    end: () => db.close(),
    label: "PGlite",
  };
}

async function main() {
  const db = await connect();
  console.log(`Checking ${db.label} for demo data…`);

  try {
    const schema = await db.query("select to_regclass('public.users') as table_name");
    if (!schema.rows[0]?.table_name) {
      console.log("No schema yet — nothing to purge.");
      return;
    }

    const users = await db.query(
      `select id from users where phone = any($1::text[]) or name = $2`,
      [DEMO_PHONES, DEMO_NAME],
    );
    const userIds = users.rows.map((row) => row.id);

    const orgs = await db.query(
      `select id from orgs where name = $1 or owner_id = any($2::uuid[])`,
      [DEMO_ORG, userIds.length ? userIds : ["00000000-0000-0000-0000-000000000000"]],
    );
    const orgIds = orgs.rows.map((row) => row.id);

    const tournaments = await db.query(
      `select id, name from tournaments
       where slug = any($1::text[]) or org_id = any($2::uuid[])`,
      [DEMO_SLUGS, orgIds.length ? orgIds : ["00000000-0000-0000-0000-000000000000"]],
    );
    const tournamentIds = tournaments.rows.map((row) => row.id);

    if (userIds.length === 0 && orgIds.length === 0 && tournamentIds.length === 0) {
      console.log("No demo data found.");
      return;
    }

    await db.query("begin");
    try {
      if (tournamentIds.length > 0) {
        for (const statement of [
          `delete from predictions where fixture_id in
             (select id from fixtures where tournament_id = any($1::uuid[]))`,
          `delete from match_events where fixture_id in
             (select id from fixtures where tournament_id = any($1::uuid[]))`,
          `delete from result_submissions where fixture_id in
             (select id from fixtures where tournament_id = any($1::uuid[]))`,
          `delete from fixtures where tournament_id = any($1::uuid[])`,
          `delete from registrations where tournament_id = any($1::uuid[])`,
          `delete from fee_ledger where tournament_id = any($1::uuid[])`,
          `delete from payments where tournament_id = any($1::uuid[])`,
          `delete from payment_links where tournament_id = any($1::uuid[])`,
          `delete from teams where tournament_id = any($1::uuid[])`,
          `delete from tournaments where id = any($1::uuid[])`,
        ]) {
          await db.query(statement, [tournamentIds]);
        }
      }

      if (orgIds.length > 0 || userIds.length > 0) {
        await db.query(
          `delete from audit_events
           where org_id = any($1::uuid[]) or actor_id = any($2::uuid[])`,
          [orgIds, userIds],
        );
      }
      if (orgIds.length > 0) {
        await db.query(`delete from players where created_by_org_id = any($1::uuid[])`, [
          orgIds,
        ]);
        await db.query(`delete from orgs where id = any($1::uuid[])`, [orgIds]);
      }
      if (userIds.length > 0) {
        await db.query(`delete from users where id = any($1::uuid[])`, [userIds]);
      }
      await db.query("commit");
    } catch (error) {
      await db.query("rollback").catch(() => undefined);
      throw error;
    }

    console.log(
      `Removed ${tournamentIds.length} tournament(s), ${orgIds.length} organisation(s), ${userIds.length} user(s).`,
    );
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error("Purge failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

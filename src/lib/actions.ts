"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { one, q, tx } from "./db";
import { clearSessionCookie, getSessionUser, requireOrganizer } from "./auth";
import {
  generateFixtures,
  getFormat,
  isFormatCode,
  normaliseConfig,
  type FormatConfig,
} from "./format";
import { slugify, randomSuffix, addDays, kickoffFor } from "./format-utils";
import { parseSquad } from "./squad-parser";
import { getTeams, getTournamentForOrg } from "./queries";
import {
  cancelPayment,
  ensurePaymentLinks,
  markPaymentPaid,
  recordOfflinePayment,
} from "./payments";

function fail(path: string, message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
}

function ok(path: string, message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}ok=${encodeURIComponent(message)}`);
}

async function audit(
  actorId: string,
  orgId: string,
  action: string,
  entity: string,
  entityId: string,
  metadata: Record<string, unknown> = {},
) {
  await q(
    `insert into audit_events (actor_id, org_id, action, entity, entity_id, metadata)
     values ($1,$2,$3,$4,$5,$6::jsonb)`,
    [actorId, orgId, action, entity, entityId, JSON.stringify(metadata)],
  );
}

async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name);
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate =
      attempt === 0 ? `${base}-${randomSuffix(4)}` : `${base}-${randomSuffix(5)}`;
    const exists = await one(`select 1 from tournaments where slug = $1`, [candidate]);
    if (!exists) return candidate;
  }
  return `${base}-${randomSuffix(8)}`;
}

export async function logoutAction(): Promise<void> {
  const user = await getSessionUser();
  if (user) {
    await q(`update users set session_version = session_version + 1 where id = $1`, [user.id]);
  }
  await clearSessionCookie();
  redirect("/");
}

export async function updateProfileAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const name = String(formData.get("name") ?? "").trim();
  const orgName = String(formData.get("orgName") ?? "").trim();

  if (name.length < 2) fail("/app/settings", "Enter your name.");
  if (name.length > 80) fail("/app/settings", "Keep your name under 80 characters.");
  if (orgName.length < 2) fail("/app/settings", "Enter an organisation name.");
  if (orgName.length > 80) fail("/app/settings", "Keep the organisation name under 80 characters.");

  await tx(async (db) => {
    await db.query(`update users set name = $2 where id = $1`, [user.id, name]);
    await db.query(
      `update orgs set name = $2 where id = $1 and owner_id = $3`,
      [user.orgId, orgName, user.id],
    );
  });

  await audit(user.id, user.orgId, "profile.updated", "user", user.id, { name, orgName });
  revalidatePath("/app");
  revalidatePath("/app/settings");
  ok("/app/settings", "Profile updated.");
}

export async function logoutEverywhereAction(): Promise<void> {
  const user = await getSessionUser();
  if (user) {
    await q(`update users set session_version = session_version + 1 where id = $1`, [user.id]);
  }
  await clearSessionCookie();
  redirect("/login");
}

export async function createTournamentAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const name = String(formData.get("name") ?? "").trim();
  const format = String(formData.get("format") ?? "LEAGUE_SINGLE");
  const startsOn = String(formData.get("startsOn") ?? "") || null;
  const endsOn = String(formData.get("endsOn") ?? "") || null;
  const venue = String(formData.get("venue") ?? "").trim() || null;
  const entryFee = Math.max(0, Math.round(Number(String(formData.get("entryFee") ?? "0").replace(/,/g, "")) || 0));
  const platformFeePercent = Math.max(
    0,
    Math.min(30, Number(formData.get("platformFeePercent") ?? 5) || 0),
  );
  const predictionsEnabled = formData.get("predictions") === "on";
  const sponsorName = String(formData.get("sponsorName") ?? "").trim() || null;

  if (name.length < 3) fail("/app/new", "Give the tournament a name of at least 3 characters.");
  if (name.length > 90) fail("/app/new", "Keep the tournament name under 90 characters.");
  if (!isFormatCode(format)) {
    fail("/app/new", "Choose a competition format from the list.");
  }

  const config: FormatConfig = normaliseConfig({
    pointsWin: Number(formData.get("pointsWin") ?? 3),
    pointsDraw: Number(formData.get("pointsDraw") ?? 1),
    pointsLoss: Number(formData.get("pointsLoss") ?? 0),
    draw: formData.get("draw") === "random" ? "random" : "seeded",
    doubleRound: formData.get("doubleRound") === "on",
    groupSize: Number(formData.get("groupSize") ?? 4),
    qualifiersPerGroup: Number(formData.get("qualifiersPerGroup") ?? 2),
    playoffTeams: Number(formData.get("playoffTeams") ?? 4),
    splitPoint: Number(formData.get("splitPoint") ?? 0),
    swissRounds: Number(formData.get("swissRounds") ?? 0),
    awayGoals: formData.get("awayGoals") === "on",
    overallFinal: formData.get("overallFinal") === "on",
    matchdayIntervalDays: Math.max(1, Number(formData.get("matchdayIntervalDays") ?? 7)),
    kickoffTime: String(formData.get("kickoffTime") ?? "16:00"),
    venue: venue ?? "",
  });

  const slug = await uniqueSlug(name);
  const tournament = await one<{ id: string }>(
    `insert into tournaments
       (org_id, name, slug, format, config, status, starts_on, ends_on, venue,
        entry_fee, platform_fee_percent, predictions_enabled, sponsor_name, created_by)
     values ($1,$2,$3,$4,$5::jsonb,'draft',$6,$7,$8,$9,$10,$11,$12,$13)
     returning id`,
    [
      user.orgId,
      name,
      slug,
      format,
      JSON.stringify(config),
      startsOn,
      endsOn,
      venue,
      entryFee,
      platformFeePercent,
      predictionsEnabled,
      sponsorName,
      user.id,
    ],
  );

  await audit(user.id, user.orgId, "tournament.created", "tournament", tournament!.id, {
    name,
    format,
  });

  revalidatePath("/app");
  redirect(`/app/t/${tournament!.id}`);
}

export async function addTeamsAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");

  const raw = String(formData.get("teams") ?? "");
  const names = raw
    .split(/[\n,]+/)
    .map((line) => line.trim().replace(/^\d+\s*[.)-]\s*/, ""))
    .filter(Boolean)
    .slice(0, 64);

  if (names.length === 0) fail(`/app/t/${tournamentId}/teams`, "Add at least one team name.");

  const existing = await getTeams(tournamentId);
  const existingLower = new Set(existing.map((team) => team.name.toLowerCase()));
  let added = 0;
  let skipped = 0;

  for (const name of names) {
    if (name.length > 60) {
      skipped += 1;
      continue;
    }
    if (existingLower.has(name.toLowerCase())) {
      skipped += 1;
      continue;
    }
    await q(
      `insert into teams (tournament_id, name) values ($1,$2)
       on conflict (tournament_id, name) do nothing`,
      [tournamentId, name],
    );
    existingLower.add(name.toLowerCase());
    added += 1;
  }

  await audit(user.id, user.orgId, "teams.added", "tournament", tournamentId, { added, skipped });
  revalidatePath(`/app/t/${tournamentId}/teams`);
  ok(
    `/app/t/${tournamentId}/teams`,
    `${added} team${added === 1 ? "" : "s"} added${skipped ? `, ${skipped} skipped` : ""}.`,
  );
}

export async function removeTeamAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const teamId = String(formData.get("teamId") ?? "");
  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");

  const played = await one(
    `select 1 from fixtures where tournament_id=$1 and (home_team_id=$2 or away_team_id=$2) limit 1`,
    [tournamentId, teamId],
  );
  if (played) fail(`/app/t/${tournamentId}/teams`, "Remove the fixtures before removing this team.");

  await q(`delete from teams where id=$1 and tournament_id=$2`, [teamId, tournamentId]);
  await audit(user.id, user.orgId, "team.removed", "team", teamId, { tournamentId });
  revalidatePath(`/app/t/${tournamentId}/teams`);
  ok(`/app/t/${tournamentId}/teams`, "Team removed.");
}

export async function updateTeamAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const teamId = String(formData.get("teamId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const shortName = String(formData.get("shortName") ?? "").trim() || null;

  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");
  if (name.length < 2) fail(`/app/t/${tournamentId}/teams`, "Enter a team name.");
  if (name.length > 60) fail(`/app/t/${tournamentId}/teams`, "Keep the team name under 60 characters.");
  if (shortName && shortName.length > 8) {
    fail(`/app/t/${tournamentId}/teams`, "Keep the short name to 8 characters or fewer.");
  }

  const team = await one<{ id: string }>(
    `select id from teams where id = $1 and tournament_id = $2`,
    [teamId, tournamentId],
  );
  if (!team) fail(`/app/t/${tournamentId}/teams`, "Team not found.");

  try {
    await q(
      `update teams set name = $3, short_name = $4 where id = $1 and tournament_id = $2`,
      [teamId, tournamentId, name, shortName],
    );
  } catch {
    fail(`/app/t/${tournamentId}/teams`, "Another team already uses that name.");
  }

  await audit(user.id, user.orgId, "team.updated", "team", teamId, {
    tournamentId,
    name,
    shortName,
  });
  revalidatePath(`/app/t/${tournamentId}/teams`);
  ok(`/app/t/${tournamentId}/teams`, "Team updated.");
}

export async function removeRegistrationAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const registrationId = String(formData.get("registrationId") ?? "");
  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");

  const registration = await one<{ id: string; team_id: string; player_id: string }>(
    `select id, team_id, player_id from registrations
     where id = $1 and tournament_id = $2`,
    [registrationId, tournamentId],
  );
  if (!registration) fail(`/app/t/${tournamentId}/teams`, "Player registration not found.");

  await q(`delete from registrations where id = $1 and tournament_id = $2`, [
    registrationId,
    tournamentId,
  ]);
  await audit(user.id, user.orgId, "registration.removed", "player", registration.player_id, {
    tournamentId,
    teamId: registration.team_id,
  });
  revalidatePath(`/app/t/${tournamentId}/teams`);
  ok(`/app/t/${tournamentId}/teams`, "Player removed from the squad.");
}

function ageFromDob(dob: string | null): number | null {
  if (!dob) return null;
  const birth = new Date(`${dob}T12:00:00Z`);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const month = now.getUTCMonth() - birth.getUTCMonth();
  if (month < 0 || (month === 0 && now.getUTCDate() < birth.getUTCDate())) age -= 1;
  return age;
}

export async function pasteSquadAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const teamId = String(formData.get("teamId") ?? "");
  const raw = String(formData.get("squad") ?? "");

  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");

  const team = await one<{ id: string; name: string }>(
    `select id, name from teams where id=$1 and tournament_id=$2`,
    [teamId, tournamentId],
  );
  if (!team) fail(`/app/t/${tournamentId}/teams`, "Team not found.");

  const { players, skipped } = parseSquad(raw);
  if (players.length === 0) {
    fail(`/app/t/${tournamentId}/teams`, "Could not read any players. Use one name per line.");
  }
  if (players.length > 40) {
    fail(`/app/t/${tournamentId}/teams`, "A squad is capped at 40 players in the pilot.");
  }

  let added = 0;
  let duplicates = 0;

  for (const player of players) {
    let existing = await one<{ id: string }>(
      `select id from players
       where created_by_org_id = $1 and lower(full_name) = lower($2)
         and (dob is not distinct from $3::date)
       order by created_at asc limit 1`,
      [user.orgId, player.name, player.dob],
    );

    let playerId = existing?.id;
    if (!playerId) {
      const inserted = await one<{ id: string }>(
        `insert into players (full_name, dob, position, public_visible, created_by_org_id)
         values ($1,$2::date,$3,false,$4) returning id`,
        [player.name, player.dob, player.position, user.orgId],
      );
      playerId = inserted!.id;

      const age = ageFromDob(player.dob);
      if (age !== null && age < 18) {
        await q(
          `insert into consent_records (player_id, kind, policy_version, granted)
           values ($1,'public_profile','v1',false)`,
          [playerId],
        );
      }
    }

    const registration = await one<{ id: string }>(
      `insert into registrations (tournament_id, team_id, player_id, jersey_no, is_captain)
       values ($1,$2,$3,$4,$5)
       on conflict (tournament_id, player_id) do nothing
       returning id`,
      [tournamentId, teamId, playerId, player.jerseyNo, player.captain],
    );
    if (registration) added += 1;
    else duplicates += 1;
  }

  await audit(user.id, user.orgId, "squad.pasted", "team", teamId, {
    tournamentId,
    added,
    duplicates,
    skipped: skipped.length,
  });

  revalidatePath(`/app/t/${tournamentId}/teams`);
  const notes = [`${added} player${added === 1 ? "" : "s"} added`];
  if (duplicates) notes.push(`${duplicates} already registered`);
  if (skipped.length) notes.push(`${skipped.length} line${skipped.length === 1 ? "" : "s"} skipped`);
  ok(`/app/t/${tournamentId}/teams`, `${notes.join(" · ")}.`);
}

export async function generateFixturesAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");

  const teams = await getTeams(tournamentId);
  if (teams.length < 2) {
    fail(`/app/t/${tournamentId}/fixtures`, "Add at least two teams before generating fixtures.");
  }

  const played = await one<{ count: string }>(
    `select count(*)::text as count from fixtures
     where tournament_id=$1 and status in ('completed','awarded','live')`,
    [tournamentId],
  );
  if (Number(played?.count ?? 0) > 0) {
    fail(
      `/app/t/${tournamentId}/fixtures`,
      "Results already exist. Clear them before regenerating the fixture list.",
    );
  }

  const config = normaliseConfig(tournament.config as Partial<FormatConfig>);
  const format = getFormat(tournament.format);
  if (format.manual) {
    fail(
      `/app/t/${tournamentId}/fixtures`,
      "This format uses manual fixtures. Add them one by one below.",
    );
  }
  if (teams.length < format.minTeams || teams.length > format.maxTeams) {
    fail(
      `/app/t/${tournamentId}/fixtures`,
      `${format.label} supports ${format.minTeams}–${format.maxTeams} teams.`,
    );
  }

  let generated;
  try {
    generated = generateFixtures(format.code, teams, config);
  } catch (error) {
    fail(
      `/app/t/${tournamentId}/fixtures`,
      error instanceof Error ? error.message : "Could not generate fixtures.",
    );
  }

  const baseDate = tournament.starts_on || new Date().toISOString().slice(0, 10);
  const ids = new Map<number, string>();
  for (const fixture of generated.fixtures) ids.set(fixture.matchNo, randomUUID());

  await tx(async (db) => {
    await db.query(`delete from fixtures where tournament_id=$1`, [tournamentId]);

    let lastDate = baseDate;
    for (const fixture of generated.fixtures) {
      const date = addDays(baseDate, (fixture.round - 1) * config.matchdayIntervalDays);
      lastDate = date;
      const kickoff = kickoffFor(date, config.kickoffTime);

      await db.query(
        `insert into fixtures
           (id, tournament_id, match_no, round, stage, group_name, tie_no, leg,
            home_label, away_label, home_team_id, away_team_id, kickoff_at, venue,
            status, next_fixture_id, next_slot)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,null,$16)`,
        [
          ids.get(fixture.matchNo),
          tournamentId,
          fixture.matchNo,
          fixture.round,
          fixture.stage,
          fixture.groupName,
          fixture.tieNo,
          fixture.leg,
          fixture.homeLabel,
          fixture.awayLabel,
          fixture.homeTeamId,
          fixture.awayTeamId,
          kickoff,
          config.venue || tournament.venue || null,
          fixture.status,
          fixture.nextSlot,
        ],
      );
    }

    // The next/loser references are self-referencing FKs, so they can only be
    // written once every row exists.
    for (const fixture of generated.fixtures) {
      const nextId = fixture.nextMatchNo ? ids.get(fixture.nextMatchNo) ?? null : null;
      const loserId = fixture.loserMatchNo ? ids.get(fixture.loserMatchNo) ?? null : null;
      await db.query(
        `update fixtures set next_fixture_id = $2, loser_fixture_id = $3 where id = $1`,
        [ids.get(fixture.matchNo), nextId, loserId],
      );
    }

    await db.query(
      `update tournaments
       set starts_on = coalesce(starts_on, $2::date),
           ends_on = $3::date,
           status = case when status = 'draft' then 'published' else status end,
           updated_at = now()
       where id = $1`,
      [tournamentId, baseDate, lastDate],
    );
  });

  await audit(user.id, user.orgId, "fixtures.generated", "tournament", tournamentId, {
    count: generated.fixtures.length,
    warnings: generated.warnings,
  });

  revalidatePath(`/app/t/${tournamentId}/fixtures`);
  revalidatePath(`/t/${tournament.slug}`);
  ok(
    `/app/t/${tournamentId}/fixtures`,
    `${generated.fixtures.length} fixtures generated${generated.warnings.length ? ` · ${generated.warnings.join(" ")}` : ""}`,
  );
}

export async function updateTournamentAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");

  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 3) fail(`/app/t/${tournamentId}/settings`, "Name is too short.");

  const entryFee = Math.max(
    0,
    Math.round(Number(String(formData.get("entryFee") ?? "0").replace(/,/g, "")) || 0),
  );
  const platformFeePercent = Math.max(
    0,
    Math.min(30, Number(formData.get("platformFeePercent") ?? 5) || 0),
  );
  const sponsorName = String(formData.get("sponsorName") ?? "").trim() || null;
  const venue = String(formData.get("venue") ?? "").trim() || null;
  const startsOn = String(formData.get("startsOn") ?? "") || null;
  const endsOn = String(formData.get("endsOn") ?? "") || null;
  const predictionsEnabled = formData.get("predictions") === "on";

  await q(
    `update tournaments
     set name=$2, entry_fee=$3, platform_fee_percent=$4, sponsor_name=$5, venue=$6,
         starts_on=$7, ends_on=$8, predictions_enabled=$9, updated_at=now()
     where id=$1`,
    [
      tournamentId,
      name,
      entryFee,
      platformFeePercent,
      sponsorName,
      venue,
      startsOn,
      endsOn,
      predictionsEnabled,
    ],
  );

  await audit(user.id, user.orgId, "tournament.updated", "tournament", tournamentId, {
    name,
    entryFee,
    platformFeePercent,
    predictionsEnabled,
  });
  revalidatePath(`/app/t/${tournamentId}/settings`);
  revalidatePath(`/t/${tournament.slug}`);
  ok(`/app/t/${tournamentId}/settings`, "Settings saved.");
}

export async function setTournamentStatusAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const status = String(formData.get("status") ?? "");
  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");
  if (!["draft", "published", "live", "completed", "archived"].includes(status)) {
    fail(`/app/t/${tournamentId}/settings`, "Unknown status.");
  }

  await q(`update tournaments set status=$2, updated_at=now() where id=$1`, [
    tournamentId,
    status,
  ]);
  await audit(user.id, user.orgId, "tournament.status", "tournament", tournamentId, { status });
  revalidatePath(`/app/t/${tournamentId}/settings`);
  revalidatePath(`/t/${tournament.slug}`);
  ok(`/app/t/${tournamentId}/settings`, `Tournament marked ${status}.`);
}

export async function deleteTournamentAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");
  if (tournament.status !== "draft") {
    fail(
      `/app/t/${tournamentId}/settings`,
      "Only a draft can be deleted. Archive it instead to keep the record.",
    );
  }

  await q(`delete from tournaments where id = $1 and org_id = $2 and status = 'draft'`, [
    tournamentId,
    user.orgId,
  ]);
  await audit(user.id, user.orgId, "tournament.deleted", "tournament", tournamentId, {
    name: tournament.name,
    format: tournament.format,
  });
  revalidatePath("/app");
  ok("/app", `${tournament.name} deleted.`);
}

export async function markFeeAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const teamId = String(formData.get("teamId") ?? "");
  const method = String(formData.get("method") ?? "cash");
  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");

  const team = await one<{ id: string; name: string }>(
    `select id, name from teams where id=$1 and tournament_id=$2`,
    [teamId, tournamentId],
  );
  if (!team) fail(`/app/t/${tournamentId}/fees`, "Team not found.");

  const paid = await one<{ total: string }>(
    `select coalesce(sum(amount),0)::text as total from fee_ledger
     where tournament_id=$1 and team_id=$2`,
    [tournamentId, teamId],
  );
  const remaining = tournament.entry_fee - Number(paid?.total ?? 0);
  if (remaining <= 0) {
    fail(`/app/t/${tournamentId}/fees`, `${team.name} is already marked paid.`);
  }
  if (method !== "cash" && method !== "transfer") {
    fail(
      `/app/t/${tournamentId}/fees`,
      "Card payments are confirmed by Paystack. Mark only cash or transfer here.",
    );
  }

  await recordOfflinePayment({
    tournamentId,
    teamId,
    amount: remaining,
    method,
    recordedBy: user.id,
  });
  await audit(user.id, user.orgId, "fee.marked", "team", teamId, {
    tournamentId,
    amount: remaining,
    method,
  });

  revalidatePath(`/app/t/${tournamentId}/fees`);
  revalidatePath(`/app/t/${tournamentId}/payments`);
  ok(`/app/t/${tournamentId}/fees`, `${team.name}: ${remaining.toLocaleString("en-NG")} recorded.`);
}

export async function ensurePaymentLinksAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");

  const links = await ensurePaymentLinks(tournamentId);
  await audit(user.id, user.orgId, "payment_links.ensured", "tournament", tournamentId, {
    count: links.length,
  });
  revalidatePath(`/app/t/${tournamentId}/payments`);
  ok(`/app/t/${tournamentId}/payments`, `${links.length} payment links ready.`);
}

export async function confirmPaymentAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const paymentId = String(formData.get("paymentId") ?? "");
  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");

  const payment = await one<{ reference: string; status: string; method: string }>(
    `select reference, status, method from payments where id = $1 and tournament_id = $2`,
    [paymentId, tournamentId],
  );
  if (!payment) fail(`/app/t/${tournamentId}/payments`, "Payment not found.");
  if (payment.status === "paid") {
    fail(`/app/t/${tournamentId}/payments`, "That payment is already confirmed.");
  }

  const result = await markPaymentPaid(payment.reference);
  if (!result.ok) {
    fail(`/app/t/${tournamentId}/payments`, result.error ?? "Could not confirm the payment.");
  }

  await audit(user.id, user.orgId, "payment.confirmed", "payment", paymentId, {
    tournamentId,
    reference: payment.reference,
    method: payment.method,
  });
  revalidatePath(`/app/t/${tournamentId}/payments`);
  revalidatePath(`/app/t/${tournamentId}/fees`);
  ok(`/app/t/${tournamentId}/payments`, "Payment confirmed and added to the ledger.");
}

export async function cancelPaymentAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const paymentId = String(formData.get("paymentId") ?? "");
  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");

  const cancelled = await cancelPayment(paymentId, tournamentId);
  if (!cancelled) {
    fail(`/app/t/${tournamentId}/payments`, "Only a pending payment can be cancelled.");
  }
  await audit(user.id, user.orgId, "payment.cancelled", "payment", paymentId, {
    tournamentId,
  });
  revalidatePath(`/app/t/${tournamentId}/payments`);
  ok(`/app/t/${tournamentId}/payments`, "Payment cancelled.");
}

export async function rescheduleFixtureAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const fixtureId = String(formData.get("fixtureId") ?? "");
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "16:00");
  const venue = String(formData.get("venue") ?? "").trim() || null;

  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    fail(`/app/t/${tournamentId}/fixtures`, "Choose a valid date.");
  }

  const fixture = await one<{ id: string; status: string }>(
    `select id, status from fixtures where id=$1 and tournament_id=$2`,
    [fixtureId, tournamentId],
  );
  if (!fixture) fail(`/app/t/${tournamentId}/fixtures`, "Fixture not found.");
  if (fixture.status === "completed") {
    fail(`/app/t/${tournamentId}/fixtures`, "Completed matches cannot be rescheduled.");
  }

  await q(
    `update fixtures set kickoff_at=$3, venue=$4, updated_at=now() where id=$1 and tournament_id=$2`,
    [fixtureId, tournamentId, kickoffFor(date, time), venue],
  );
  await audit(user.id, user.orgId, "fixture.rescheduled", "fixture", fixtureId, {
    tournamentId,
    date,
    time,
  });
  revalidatePath(`/app/t/${tournamentId}/fixtures`);
  revalidatePath(`/t/${tournament.slug}`);
  ok(`/app/t/${tournamentId}/fixtures`, "Fixture rescheduled.");
}

export async function addManualFixtureAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const homeTeamId = String(formData.get("homeTeamId") ?? "");
  const awayTeamId = String(formData.get("awayTeamId") ?? "");
  const round = Math.max(1, Number(formData.get("round") ?? 1) || 1);
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "16:00");
  const venue = String(formData.get("venue") ?? "").trim() || null;
  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");
  if (tournament.format !== "CUSTOM_MANUAL") {
    fail(`/app/t/${tournamentId}/fixtures`, "Manual fixtures are only available for the manual format.");
  }
  if (!homeTeamId || !awayTeamId || homeTeamId === awayTeamId) {
    fail(`/app/t/${tournamentId}/fixtures`, "Choose two different teams.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    fail(`/app/t/${tournamentId}/fixtures`, "Choose a valid date.");
  }

  const both = await q<{ id: string }>(
    `select id from teams where tournament_id=$1 and id = any($2::uuid[])`,
    [tournamentId, [homeTeamId, awayTeamId]],
  );
  if (both.length !== 2) fail(`/app/t/${tournamentId}/fixtures`, "Those teams are not in this competition.");

  const next = await one<{ match_no: number }>(
    `select coalesce(max(match_no),0) + 1 as match_no from fixtures where tournament_id=$1`,
    [tournamentId],
  );

  await q(
    `insert into fixtures
       (tournament_id, match_no, round, stage, home_team_id, away_team_id,
        kickoff_at, venue, status)
     values ($1,$2,$3,'league',$4,$5,$6,$7,'scheduled')`,
    [
      tournamentId,
      next?.match_no ?? 1,
      round,
      homeTeamId,
      awayTeamId,
      kickoffFor(date, time),
      venue ?? tournament.venue,
    ],
  );

  await audit(user.id, user.orgId, "fixture.created", "tournament", tournamentId, {
    homeTeamId,
    awayTeamId,
    round,
  });
  revalidatePath(`/app/t/${tournamentId}/fixtures`);
  revalidatePath(`/t/${tournament.slug}`);
  ok(`/app/t/${tournamentId}/fixtures`, "Fixture added.");
}

export async function deleteManualFixtureAction(formData: FormData): Promise<void> {
  const user = await requireOrganizer();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const fixtureId = String(formData.get("fixtureId") ?? "");
  const tournament = await getTournamentForOrg(tournamentId, user.orgId);
  if (!tournament) fail("/app", "Tournament not found.");
  if (tournament.format !== "CUSTOM_MANUAL") {
    fail(`/app/t/${tournamentId}/fixtures`, "Only manual fixtures can be deleted here.");
  }
  const fixture = await one<{ status: string }>(
    `select status from fixtures where id=$1 and tournament_id=$2`,
    [fixtureId, tournamentId],
  );
  if (!fixture) fail(`/app/t/${tournamentId}/fixtures`, "Fixture not found.");
  if (fixture.status === "completed" || fixture.status === "awarded") {
    fail(`/app/t/${tournamentId}/fixtures`, "Clear the result before deleting the fixture.");
  }

  await q(`delete from fixtures where id=$1 and tournament_id=$2`, [fixtureId, tournamentId]);
  await audit(user.id, user.orgId, "fixture.deleted", "fixture", fixtureId, { tournamentId });
  revalidatePath(`/app/t/${tournamentId}/fixtures`);
  revalidatePath(`/t/${tournament.slug}`);
  ok(`/app/t/${tournamentId}/fixtures`, "Fixture deleted.");
}

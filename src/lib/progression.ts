import { addDays, kickoffFor } from "./format-utils";
import {
  groupQualifierSlots,
  playoffSlots,
  swissRoundFixtures,
} from "./format";
import { normaliseConfig, type FormatConfig } from "./format/types";
import { computeStandings, winnerOf, type StandingMatch } from "./standings";
import type { TeamRow } from "./types";

export interface DbLike {
  query: <T = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ) => Promise<{ rows: T[] }>;
}

export interface ProgressFixture {
  id: string;
  tournament_id: string;
  match_no: number;
  round: number;
  stage: string;
  group_name: string | null;
  tie_no: number | null;
  leg: number | null;
  home_label: string | null;
  away_label: string | null;
  home_team_id: string | null;
  away_team_id: string | null;
  status: string;
  home_score: number | null;
  away_score: number | null;
  penalty_home: number | null;
  penalty_away: number | null;
  next_fixture_id: string | null;
  next_slot: "home" | "away" | null;
  loser_fixture_id: string | null;
  loser_slot: "home" | "away" | null;
}

interface TournamentProgressRow {
  format: string;
  config: Record<string, unknown>;
  starts_on: string | null;
  venue: string | null;
}

const COMPLETE = new Set(["completed", "awarded", "bye"]);

function isResolved(fixture: ProgressFixture): boolean {
  return COMPLETE.has(fixture.status);
}

function winnerFrom(fixture: ProgressFixture): string | null {
  return winnerOf({
    homeTeamId: fixture.home_team_id,
    awayTeamId: fixture.away_team_id,
    homeScore: fixture.home_score,
    awayScore: fixture.away_score,
    penaltyHome: fixture.penalty_home,
    penaltyAway: fixture.penalty_away,
    status: fixture.status,
  });
}

function bracketFixtures(fixtures: ProgressFixture[]): ProgressFixture[] {
  return fixtures.filter((fixture) => /^R\d+$/.test(fixture.stage));
}

function stageNumber(stage: string): number {
  const match = /^R(\d+)$/.exec(stage);
  return match ? Number(match[1]) : 999;
}

function sortBracket(fixtures: ProgressFixture[]): ProgressFixture[] {
  return [...fixtures].sort(
    (a, b) => stageNumber(a.stage) - stageNumber(b.stage) || a.match_no - b.match_no,
  );
}

async function loadState(db: DbLike, tournamentId: string) {
  const tournamentResult = await db.query<TournamentProgressRow>(
    `select format, config, starts_on::text as starts_on, venue
     from tournaments where id = $1`,
    [tournamentId],
  );
  const fixturesResult = await db.query<ProgressFixture>(
    `select id, tournament_id, match_no, round, stage, group_name, tie_no, leg,
            home_label, away_label,
            home_team_id, away_team_id, status, home_score, away_score,
            penalty_home, penalty_away, next_fixture_id, next_slot,
            loser_fixture_id, loser_slot
     from fixtures where tournament_id = $1
     order by round asc, match_no asc`,
    [tournamentId],
  );
  const teamsResult = await db.query<TeamRow>(
    `select id, tournament_id, name, short_name, crest_url
     from teams where tournament_id = $1 order by name asc`,
    [tournamentId],
  );

  return {
    tournament: tournamentResult.rows[0],
    fixtures: fixturesResult.rows,
    teams: teamsResult.rows,
    config: normaliseConfig(tournamentResult.rows[0]?.config as Partial<FormatConfig> | null),
  };
}

async function setPair(
  db: DbLike,
  fixture: ProgressFixture,
  homeTeamId: string | null,
  awayTeamId: string | null,
  status?: string,
) {
  fixture.home_team_id = homeTeamId;
  fixture.away_team_id = awayTeamId;
  if (status) fixture.status = status;
  await db.query(
    `update fixtures
     set home_team_id = $2, away_team_id = $3,
         status = coalesce($4::text, status), updated_at = now()
     where id = $1`,
    [fixture.id, homeTeamId, awayTeamId, status ?? null],
  );
}

async function setSlot(
  db: DbLike,
  target: ProgressFixture,
  slot: "home" | "away",
  teamId: string,
) {
  if (slot === "home") target.home_team_id = teamId;
  else target.away_team_id = teamId;
  await db.query(
    `update fixtures set ${slot === "home" ? "home_team_id" : "away_team_id"} = $2,
            updated_at = now()
     where id = $1`,
    [target.id, teamId],
  );
}

async function setStatus(db: DbLike, fixture: ProgressFixture, status: string) {
  fixture.status = status;
  await db.query(`update fixtures set status = $2, updated_at = now() where id = $1`, [
    fixture.id,
    status,
  ]);
}

async function clearSlots(
  db: DbLike,
  fixtures: ProgressFixture[],
  { resetByes = false }: { resetByes?: boolean } = {},
) {
  for (const fixture of fixtures) {
    fixture.home_team_id = null;
    fixture.away_team_id = null;
    if (resetByes && fixture.status === "bye") fixture.status = "scheduled";
    await db.query(
      `update fixtures
       set home_team_id = null, away_team_id = null,
           status = case when $2::boolean and status = 'bye' then 'scheduled' else status end,
           updated_at = now()
       where id = $1`,
      [fixture.id, resetByes],
    );
  }
}

function standingsFor(
  teams: TeamRow[],
  fixtures: ProgressFixture[],
  config: FormatConfig,
  filter?: (fixture: ProgressFixture) => boolean,
) {
  const matches: StandingMatch[] = fixtures
    .filter((fixture) => (filter ? filter(fixture) : true))
    .map((fixture) => ({
      homeTeamId: fixture.home_team_id,
      awayTeamId: fixture.away_team_id,
      homeScore: fixture.home_score,
      awayScore: fixture.away_score,
      status: fixture.status,
    }));
  return computeStandings(
    teams.map((team) => ({ id: team.id, name: team.name })),
    matches,
    config,
  );
}

function allPlayed(fixtures: ProgressFixture[]): boolean {
  return fixtures.length > 0 && fixtures.every(isResolved);
}

function groupList(fixtures: ProgressFixture[]): string[] {
  return [...new Set(fixtures.map((fixture) => fixture.group_name).filter((name): name is string => Boolean(name)))].sort();
}

function rankedGroups(
  teams: TeamRow[],
  fixtures: ProgressFixture[],
  config: FormatConfig,
) {
  const names = groupList(fixtures);
  return names.map((name) => {
    const groupTeams = teams.filter((team) =>
      fixtures.some(
        (fixture) =>
          fixture.stage === "group" &&
          fixture.group_name === name &&
          (fixture.home_team_id === team.id || fixture.away_team_id === team.id),
      ),
    );
    return {
      name,
      table: standingsFor(
        groupTeams,
        fixtures,
        config,
        (fixture) => fixture.stage === "group" && fixture.group_name === name,
      ),
    };
  });
}

/** Advance a single-elimination bracket from the results already in the rows. */
async function advanceSingleBracket(db: DbLike, fixtures: ProgressFixture[]) {
  const bracket = sortBracket(bracketFixtures(fixtures));
  for (const fixture of bracket) {
    const winner = winnerFrom(fixture);
    if (!winner || !fixture.next_fixture_id) continue;
    const next = fixtures.find((candidate) => candidate.id === fixture.next_fixture_id);
    if (!next) continue;
    if (fixture.next_slot === "home") await setSlot(db, next, "home", winner);
    else if (fixture.next_slot === "away") await setSlot(db, next, "away", winner);
  }
}

function aggregateWinner(legs: ProgressFixture[], config: FormatConfig): string | null {
  const first = legs.find((leg) => leg.leg === 1);
  const second = legs.find((leg) => leg.leg === 2);
  if (!first || !second) return null;
  if (first.status === "bye" || second.status === "bye") {
    return first.home_team_id ?? first.away_team_id ?? second.home_team_id ?? second.away_team_id;
  }
  if (!isResolved(first) || !isResolved(second)) return null;
  if (
    first.home_team_id === null ||
    first.away_team_id === null ||
    second.home_team_id === null ||
    second.away_team_id === null
  ) {
    return null;
  }
  if (first.home_score === null || first.away_score === null || second.home_score === null || second.away_score === null) {
    return null;
  }

  const firstTeam = first.home_team_id;
  const secondTeam = first.away_team_id;
  const aggregateFirst = first.home_score + second.away_score;
  const aggregateSecond = first.away_score + second.home_score;

  if (aggregateFirst > aggregateSecond) return firstTeam;
  if (aggregateSecond > aggregateFirst) return secondTeam;

  if (config.awayGoals) {
    const firstAway = first.away_score;
    const secondAway = second.home_score;
    if (firstAway > secondAway) return firstTeam;
    if (secondAway > firstAway) return secondTeam;
  }

  if (
    second.penalty_home !== null &&
    second.penalty_away !== null &&
    second.penalty_home !== second.penalty_away
  ) {
    return second.penalty_home > second.penalty_away
      ? second.home_team_id
      : second.away_team_id;
  }
  return null;
}

async function advanceTwoLeggedBracket(
  db: DbLike,
  fixtures: ProgressFixture[],
  config: FormatConfig,
) {
  const bracket = bracketFixtures(fixtures);
  const stages = [...new Set(bracket.map((fixture) => fixture.stage))].sort(
    (a, b) => stageNumber(a) - stageNumber(b),
  );

  for (const stage of stages) {
    const stageFixtures = bracket.filter((fixture) => fixture.stage === stage);
    const tieNumbers = [...new Set(stageFixtures.map((fixture) => fixture.tie_no ?? 0))].sort(
      (a, b) => a - b,
    );
    for (const tieNo of tieNumbers) {
      const legs = stageFixtures.filter((fixture) => (fixture.tie_no ?? 0) === tieNo);
      const winner = aggregateWinner(legs, config);
      if (!winner) continue;
      const decider = legs.find((leg) => leg.leg === 2) ?? legs[0];
      if (!decider?.next_fixture_id) continue;
      const next = fixtures.find((fixture) => fixture.id === decider.next_fixture_id);
      if (!next) continue;
      if (decider.next_slot === "home") await setSlot(db, next, "home", winner);
      else if (decider.next_slot === "away") await setSlot(db, next, "away", winner);
    }
  }
}

function fixtureById(fixtures: ProgressFixture[]): Map<string, ProgressFixture> {
  return new Map(fixtures.map((fixture) => [fixture.id, fixture]));
}

/**
 * Double elimination: winners advance, losers drop into the losers bracket,
 * and the two bracket champions meet in the grand final.
 */
async function advanceDoubleElimination(db: DbLike, fixtures: ProgressFixture[]) {
  const byId = fixtureById(fixtures);
  const wb = fixtures
    .filter((fixture) => fixture.stage === "wb")
    .sort((a, b) => a.round - b.round || a.match_no - b.match_no);
  const lb = fixtures
    .filter((fixture) => fixture.stage === "lb")
    .sort((a, b) => a.round - b.round || a.match_no - b.match_no);
  const gf = fixtures.find((fixture) => fixture.stage === "gf");

  // Feeders let us distinguish a genuine bye from an unresolved branch.
  const feeders = new Map<string, ProgressFixture[]>();
  for (const fixture of fixtures) {
    for (const [targetId, slot] of [
      [fixture.next_fixture_id, fixture.next_slot],
      [fixture.loser_fixture_id, fixture.loser_slot],
    ] as const) {
      if (!targetId || !slot) continue;
      const list = feeders.get(targetId) ?? [];
      list.push(fixture);
      feeders.set(targetId, list);
    }
  }

  const settleByes = async (match: ProgressFixture) => {
    if (match.status !== "scheduled") return;
    const home = match.home_team_id;
    const away = match.away_team_id;
    if (home && away) return;
    if (!home && !away) return;
    const possible = feeders.get(match.id) ?? [];
    const missingSlot = home ? "away" : "home";
    const missingFeeders = possible.filter((feeder) => {
      const slot = feeder.next_fixture_id === match.id ? feeder.next_slot : feeder.loser_slot;
      return slot === missingSlot;
    });
    if (missingFeeders.length === 0) {
      await setStatus(db, match, "bye");
      return;
    }
    if (missingFeeders.every((feeder) => isResolved(feeder))) {
      await setStatus(db, match, "bye");
    }
  };

  for (const match of wb) {
    await settleByes(match);
    if (!isResolved(match)) continue;
    const winner = winnerFrom(match);
    if (!winner) continue;

    if (match.next_fixture_id) {
      const next = byId.get(match.next_fixture_id);
      if (next && match.next_slot) await setSlot(db, next, match.next_slot, winner);
    }

    if (match.loser_fixture_id && match.loser_slot && match.status !== "bye") {
      if (
        match.home_team_id &&
        match.away_team_id &&
        match.home_score !== null &&
        match.away_score !== null
      ) {
        const loser =
          winner === match.home_team_id ? match.away_team_id : match.home_team_id;
        if (loser) {
          const drop = byId.get(match.loser_fixture_id);
          if (drop) await setSlot(db, drop, match.loser_slot, loser);
        }
      }
    }
  }

  for (const match of lb) {
    await settleByes(match);
    if (!isResolved(match)) continue;
    const winner = winnerFrom(match);
    if (!winner || !match.next_fixture_id) continue;
    const next = byId.get(match.next_fixture_id);
    if (next && match.next_slot) await setSlot(db, next, match.next_slot, winner);
  }

  if (gf) {
    const wbFinal = wb.filter((match) => match.stage === "wb").at(-1);
    const lbFinal = lb.at(-1);
    const wbWinner = wbFinal ? winnerFrom(wbFinal) : null;
    const lbWinner = lbFinal ? winnerFrom(lbFinal) : null;
    if (wbWinner) await setSlot(db, gf, "home", wbWinner);
    if (lbWinner) await setSlot(db, gf, "away", lbWinner);
  }
}

function firstBracketRound(fixtures: ProgressFixture[]): ProgressFixture[] {
  const bracket = bracketFixtures(fixtures);
  if (bracket.length === 0) return [];
  const firstStage = Math.min(...bracket.map((fixture) => stageNumber(fixture.stage)));
  return bracket
    .filter((fixture) => stageNumber(fixture.stage) === firstStage)
    .sort((a, b) => a.match_no - b.match_no);
}

function bracketSizeFromFirstRound(
  firstRound: ProgressFixture[],
  twoLegged: boolean,
): number {
  const count = twoLegged
    ? new Set(firstRound.map((fixture) => fixture.tie_no ?? fixture.match_no)).size
    : firstRound.length;
  return Math.max(2, count * 2);
}

async function assignFirstRound(
  db: DbLike,
  fixtures: ProgressFixture[],
  teamsBySlot: Array<string | null>,
  twoLegged: boolean,
) {
  const firstStage = Math.min(...bracketFixtures(fixtures).map((fixture) => stageNumber(fixture.stage)));
  const firstRound = bracketFixtures(fixtures)
    .filter((fixture) => stageNumber(fixture.stage) === firstStage)
    .sort((a, b) => a.match_no - b.match_no);

  if (twoLegged) {
    const ties = [...new Set(firstRound.map((fixture) => fixture.tie_no ?? 0))].sort(
      (a, b) => a - b,
    );
    for (const tieNo of ties) {
      const legs = firstRound.filter((fixture) => (fixture.tie_no ?? 0) === tieNo);
      const index = tieNo - 1;
      const home = teamsBySlot[index * 2] ?? null;
      const away = teamsBySlot[index * 2 + 1] ?? null;
      for (const leg of legs) {
        if (leg.leg === 1) await setPair(db, leg, home, away);
        else await setPair(db, leg, away, home);
      }
    }
    return;
  }

  for (let index = 0; index < firstRound.length; index++) {
    await setPair(
      db,
      firstRound[index],
      teamsBySlot[index * 2] ?? null,
      teamsBySlot[index * 2 + 1] ?? null,
    );
  }
}

async function applyBracketByes(fixtures: ProgressFixture[], twoLegged: boolean) {
  const bracket = sortBracket(bracketFixtures(fixtures));
  if (bracket.length === 0) return;
  const firstStage = stageNumber(bracket[0].stage);
  const byMatchNo = new Map(bracket.map((fixture) => [fixture.match_no, fixture]));

  if (twoLegged) {
    const legs = bracket.filter(
      (fixture) => stageNumber(fixture.stage) === firstStage && fixture.leg === 1,
    );
    for (const legOne of legs) {
      const home = legOne.home_team_id;
      const away = legOne.away_team_id;
      if ((home && away) || (!home && !away)) continue;
      const winner = home ?? away;
      const legTwo = bracket.find(
        (fixture) =>
          fixture.stage === legOne.stage &&
          fixture.tie_no === legOne.tie_no &&
          fixture.leg === 2,
      );
      legOne.status = "bye";
      if (legTwo) {
        legTwo.status = "bye";
        if (legTwo.next_fixture_id && winner) {
          const next = byMatchNo.get(
            bracket.find((fixture) => fixture.id === legTwo.next_fixture_id)?.match_no ?? -1,
          );
          if (next && legTwo.next_slot === "home") next.home_team_id = winner;
          if (next && legTwo.next_slot === "away") next.away_team_id = winner;
        }
      }
    }
    return;
  }

  for (const fixture of bracket.filter(
    (candidate) => stageNumber(candidate.stage) === firstStage,
  )) {
    const home = fixture.home_team_id;
    const away = fixture.away_team_id;
    if ((home && away) || (!home && !away)) continue;
    fixture.status = "bye";
    if (!fixture.next_fixture_id) continue;
    const next = byMatchNo.get(
      bracket.find((candidate) => candidate.id === fixture.next_fixture_id)?.match_no ?? -1,
    );
    const winner = home ?? away;
    if (next && winner && fixture.next_slot === "home") next.home_team_id = winner;
    if (next && winner && fixture.next_slot === "away") next.away_team_id = winner;
  }
}

async function persistByeFlags(db: DbLike, fixtures: ProgressFixture[]) {
  for (const fixture of fixtures) {
    if (fixture.status !== "bye") continue;
    await db.query(
      `update fixtures set home_team_id=$2, away_team_id=$3, status='bye', updated_at=now()
       where id=$1 and status <> 'bye'`,
      [fixture.id, fixture.home_team_id, fixture.away_team_id],
    );
  }
}

async function populateGroupBracket(
  db: DbLike,
  fixtures: ProgressFixture[],
  teams: TeamRow[],
  config: FormatConfig,
  twoLegged: boolean,
) {
  const firstRound = firstBracketRound(fixtures);
  const size = bracketSizeFromFirstRound(firstRound, twoLegged);
  const groups = rankedGroups(teams, fixtures, config);
  if (groups.length === 0) return;

  const slots = groupQualifierSlots(
    groups.length,
    config.qualifiersPerGroup,
    size,
  );
  const teamsBySlot = slots.map((slot) => {
    if (!slot) return null;
    const group = groups[slot.group];
    return group?.table[slot.rank - 1]?.teamId ?? null;
  });

  await assignFirstRound(db, fixtures, teamsBySlot, twoLegged);
  await applyBracketByes(fixtures, twoLegged);
  await persistByeFlags(db, fixtures);
}

async function populatePlayoffs(
  db: DbLike,
  fixtures: ProgressFixture[],
  teams: TeamRow[],
  config: FormatConfig,
) {
  const firstRound = firstBracketRound(fixtures);
  const size = bracketSizeFromFirstRound(firstRound, false);
  const table = standingsFor(
    teams,
    fixtures,
    config,
    (fixture) => fixture.stage === "league",
  );
  const slots = playoffSlots(table.length, config.playoffTeams, size);
  const teamsBySlot = slots.map((position) =>
    position ? table[position - 1]?.teamId ?? null : null,
  );
  await assignFirstRound(db, fixtures, teamsBySlot, false);
  await applyBracketByes(fixtures, false);
  await persistByeFlags(db, fixtures);
}

async function populateSplit(
  db: DbLike,
  fixtures: ProgressFixture[],
  teams: TeamRow[],
  config: FormatConfig,
) {
  const table = standingsFor(
    teams,
    fixtures,
    config,
    (fixture) => fixture.stage === "league",
  );
  if (table.length < 2) return;
  const splitPoint = Math.max(
    2,
    Math.min(table.length - 2, config.splitPoint || Math.ceil(table.length / 2)),
  );
  const map = new Map<string, string>();
  table.slice(0, splitPoint).forEach((row, index) => {
    map.set(`Championship ${index + 1}`, row.teamId);
  });
  table.slice(splitPoint).forEach((row, index) => {
    map.set(`Relegation ${index + 1}`, row.teamId);
  });

  const split = fixtures.filter((fixture) => fixture.stage === "split");
  for (const fixture of split) {
    const home = fixture.home_label ? map.get(fixture.home_label) ?? null : fixture.home_team_id;
    const away = fixture.away_label ? map.get(fixture.away_label) ?? null : fixture.away_team_id;
    if (fixture.home_team_id !== home || fixture.away_team_id !== away) {
      await setPair(db, fixture, home, away);
    }
  }
}

async function populateOverallFinal(
  db: DbLike,
  fixtures: ProgressFixture[],
  teams: TeamRow[],
  config: FormatConfig,
) {
  const final = fixtures.find((fixture) => fixture.stage === "final");
  if (!final) return;
  const groups = rankedGroups(teams, fixtures, config);
  if (groups.length === 0) return;
  const winners = groups
    .map((group) => group.table[0])
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.gd - a.gd ||
        b.gf - a.gf ||
        a.name.localeCompare(b.name),
    );
  if (winners.length < 2) return;
  await setPair(db, final, winners[0].teamId, winners[1].teamId);
}

function hasBracketResults(fixtures: ProgressFixture[]): boolean {
  return fixtures.some(
    (fixture) =>
      /^R\d+$/.test(fixture.stage) &&
      (fixture.status === "completed" || fixture.status === "awarded"),
  );
}

export async function recomputeProgression(
  db: DbLike,
  tournamentId: string,
): Promise<void> {
  const { tournament, fixtures, teams, config } = await loadState(db, tournamentId);
  if (!tournament) return;
  const format = tournament.format;

  const groupFixtures = fixtures.filter((fixture) => fixture.stage === "group");
  const leagueFixtures = fixtures.filter((fixture) => fixture.stage === "league");

  if (format === "KNOCKOUT_SINGLE") {
    const bracket = bracketFixtures(fixtures);
    if (bracket.length === 0) return;
    const firstStage = Math.min(...bracket.map((fixture) => stageNumber(fixture.stage)));
    await clearSlots(
      db,
      bracket.filter((fixture) => stageNumber(fixture.stage) > firstStage),
      { resetByes: true },
    );
    await advanceSingleBracket(db, fixtures);
    return;
  }

  if (format === "KNOCKOUT_TWO_LEGGED") {
    const bracket = bracketFixtures(fixtures);
    if (bracket.length === 0) return;
    const firstStage = Math.min(...bracket.map((fixture) => stageNumber(fixture.stage)));
    await clearSlots(
      db,
      bracket.filter((fixture) => stageNumber(fixture.stage) > firstStage),
      { resetByes: true },
    );
    await advanceTwoLeggedBracket(db, fixtures, config);
    return;
  }

  if (format === "KNOCKOUT_DOUBLE") {
    const wb = fixtures.filter((fixture) => fixture.stage === "wb");
    const derived = fixtures.filter(
      (fixture) =>
        fixture.stage === "lb" ||
        fixture.stage === "gf" ||
        (fixture.stage === "wb" && fixture.round > Math.min(...wb.map((row) => row.round))),
    );
    await clearSlots(db, derived, { resetByes: true });
    await advanceDoubleElimination(db, fixtures);
    return;
  }

  if (format === "GROUP_KO" || format === "GROUP_KO_TWO_LEGGED") {
    const bracket = bracketFixtures(fixtures);
    if (bracket.length === 0) return;
    const twoLegged = format === "GROUP_KO_TWO_LEGGED";
    const reseed = !hasBracketResults(bracket);
    if (reseed) await clearSlots(db, bracket, { resetByes: true });
    else {
      const firstStage = Math.min(...bracket.map((fixture) => stageNumber(fixture.stage)));
      await clearSlots(
        db,
        bracket.filter((fixture) => stageNumber(fixture.stage) > firstStage),
        { resetByes: true },
      );
    }

    if (allPlayed(groupFixtures) && reseed) {
      await populateGroupBracket(db, fixtures, teams, config, twoLegged);
    }
    if (twoLegged) await advanceTwoLeggedBracket(db, fixtures, config);
    else await advanceSingleBracket(db, fixtures);
    return;
  }

  if (format === "LEAGUE_PLAYOFFS") {
    const bracket = bracketFixtures(fixtures);
    if (bracket.length === 0) return;
    const reseed = !hasBracketResults(bracket);
    if (reseed) await clearSlots(db, bracket, { resetByes: true });
    else {
      const firstStage = Math.min(...bracket.map((fixture) => stageNumber(fixture.stage)));
      await clearSlots(
        db,
        bracket.filter((fixture) => stageNumber(fixture.stage) > firstStage),
        { resetByes: true },
      );
    }
    if (allPlayed(leagueFixtures) && reseed) {
      await populatePlayoffs(db, fixtures, teams, config);
    }
    await advanceSingleBracket(db, fixtures);
    return;
  }

  if (format === "LEAGUE_SPLIT") {
    if (allPlayed(leagueFixtures)) {
      await populateSplit(db, fixtures, teams, config);
    }
    return;
  }

  if (format === "MULTI_GROUP_LEAGUE") {
    if (allPlayed(groupFixtures)) {
      await populateOverallFinal(db, fixtures, teams, config);
    }
  }
}

/**
 * Swiss events are paired round by round. Once every match in the current
 * round is resolved, the next round is created from the live table.
 */
export async function advanceSwiss(db: DbLike, tournamentId: string): Promise<void> {
  const { tournament, fixtures, teams, config } = await loadState(db, tournamentId);
  if (!tournament || tournament.format !== "SWISS") return;

  const swiss = fixtures.filter((fixture) => fixture.stage === "swiss");
  if (swiss.length === 0) return;

  const currentRound = Math.max(...swiss.map((fixture) => fixture.round));
  const current = swiss.filter((fixture) => fixture.round === currentRound);
  if (!current.every(isResolved)) return;

  const targetRounds = Math.max(
    3,
    config.swissRounds || Math.ceil(Math.log2(Math.max(2, teams.length))) + 1,
  );
  if (currentRound >= targetRounds) return;

  const table = standingsFor(teams, fixtures, config, (fixture) => fixture.stage === "swiss");
  const playedPairs: Array<[string, string]> = swiss
    .filter((fixture) => fixture.home_team_id && fixture.away_team_id)
    .map((fixture) => [fixture.home_team_id!, fixture.away_team_id!]);

  const nextFixtures = swissRoundFixtures(
    teams.map((team) => ({ id: team.id, name: team.name })),
    currentRound + 1,
    Math.max(...fixtures.map((fixture) => fixture.match_no)) + 1,
    playedPairs,
    table.map((row) => ({
      teamId: row.teamId,
      points: row.points,
      gd: row.gd,
      gf: row.gf,
      name: row.name,
    })),
  );

  const baseDate = tournament.starts_on || new Date().toISOString().slice(0, 10);
  const date = addDays(baseDate, currentRound * config.matchdayIntervalDays);
  const venue = config.venue || tournament.venue || null;
  const kickoff = kickoffFor(date, config.kickoffTime);

  for (const fixture of nextFixtures) {
    await db.query(
      `insert into fixtures
         (tournament_id, match_no, round, stage, group_name, home_team_id,
          away_team_id, kickoff_at, venue, status)
       values ($1,$2,$3,'swiss',$4,$5,$6,$7,$8,$9)`,
      [
        tournamentId,
        fixture.matchNo,
        fixture.round,
        fixture.groupName,
        fixture.homeTeamId,
        fixture.awayTeamId,
        kickoff,
        venue,
        fixture.status,
      ],
    );
  }
}

/** Exposed for tests and for the UI's "what happens next" copy. */
export function describeProgression(format: string): string {
  switch (format) {
    case "GROUP_KO":
      return "Group tables seed the knockout bracket as soon as every group match is played.";
    case "GROUP_KO_TWO_LEGGED":
      return "Group tables seed two-legged knockout ties. Aggregate, away goals, then penalties decide.";
    case "LEAGUE_PLAYOFFS":
      return "The league table seeds the play-off bracket when the regular season is complete.";
    case "LEAGUE_SPLIT":
      return "Points carry into the championship and relegation splits after the regular season.";
    case "KNOCKOUT_DOUBLE":
      return "One loss drops a team into the losers bracket. The two champions meet in the grand final.";
    case "KNOCKOUT_TWO_LEGGED":
      return "Two legs per tie. Aggregate score, then away goals, then penalties decide who advances.";
    case "SWISS":
      return "Each round is paired by the live table. The next round appears when the current one is complete.";
    case "MULTI_GROUP_LEAGUE":
      return "Every group runs its own table. The best group winners meet in the overall final.";
    case "FESTIVAL":
      return "Fixtures and results only. No standings table is created.";
    case "CUSTOM_MANUAL":
      return "Every fixture is added by hand. The table is still computed from the results.";
    default:
      return "Results recompute the table or bracket immediately.";
  }
}

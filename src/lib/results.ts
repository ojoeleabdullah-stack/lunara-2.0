import { tx } from "./db";
import { isBracketStage } from "./format/types";
import { recomputeProgression, advanceSwiss } from "./progression";

export type ResultStatus = "scheduled" | "live" | "completed" | "postponed" | "abandoned";

export interface ResultEventInput {
  teamId: string;
  playerId?: string | null;
  type: "goal" | "own_goal" | "assist" | "yellow" | "red";
  minute?: number | null;
}

export interface RecordResultInput {
  userId: string;
  orgId: string;
  fixtureId: string;
  submissionId: string;
  homeScore: number;
  awayScore: number;
  status: ResultStatus;
  penaltyHome?: number | null;
  penaltyAway?: number | null;
  events?: ResultEventInput[];
}

export interface RecordResultOutput {
  ok: boolean;
  error?: string;
  duplicate?: boolean;
  fixture?: {
    id: string;
    status: string;
    home_score: number;
    away_score: number;
    penalty_home: number | null;
    penalty_away: number | null;
  };
}

const EVENT_TYPES = new Set(["goal", "own_goal", "assist", "yellow", "red"]);
const STATUSES = new Set(["scheduled", "live", "completed", "postponed", "abandoned"]);

function intScore(value: unknown): number | null {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > 99) return null;
  return number;
}

interface DbFixture {
  id: string;
  tournament_id: string;
  match_no: number;
  round: number;
  stage: string;
  group_name: string | null;
  tie_no: number | null;
  leg: number | null;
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

const TWO_LEGGED = new Set(["KNOCKOUT_TWO_LEGGED", "GROUP_KO_TWO_LEGGED"]);
const BRACKET = new Set([
  "KNOCKOUT_SINGLE",
  "KNOCKOUT_DOUBLE",
  "KNOCKOUT_TWO_LEGGED",
  "GROUP_KO",
  "GROUP_KO_TWO_LEGGED",
  "LEAGUE_PLAYOFFS",
]);

function isDecider(format: string, stage: string): boolean {
  if (!BRACKET.has(format)) return false;
  if (format === "GROUP_KO" || format === "GROUP_KO_TWO_LEGGED" || format === "LEAGUE_PLAYOFFS" || format === "KNOCKOUT_SINGLE" || format === "KNOCKOUT_DOUBLE") {
    return isBracketStage(stage);
  }
  return isBracketStage(stage);
}

export async function recordResult(input: RecordResultInput): Promise<RecordResultOutput> {
  const homeScore = intScore(input.homeScore);
  const awayScore = intScore(input.awayScore);
  if (homeScore === null || awayScore === null) {
    return { ok: false, error: "Scores must be whole numbers between 0 and 99." };
  }
  if (!STATUSES.has(input.status)) {
    return { ok: false, error: "Unknown match status." };
  }
  if (!input.submissionId || input.submissionId.length > 80) {
    return { ok: false, error: "Missing submission id." };
  }

  const events = (input.events ?? []).filter((event) => EVENT_TYPES.has(event.type));
  if (events.length > 60) {
    return { ok: false, error: "Too many match events." };
  }

  try {
    return await tx(async (db) => {
      const fixtureResult = await db.query<DbFixture>(
        `select f.id, f.tournament_id, f.match_no, f.round, f.stage, f.group_name,
                f.tie_no, f.leg, f.home_team_id, f.away_team_id,
                f.status, f.home_score, f.away_score, f.penalty_home, f.penalty_away,
                f.next_fixture_id, f.next_slot, f.loser_fixture_id, f.loser_slot
         from fixtures f
         join tournaments t on t.id = f.tournament_id
         where f.id = $1 and t.org_id = $2
         for update of f`,
        [input.fixtureId, input.orgId],
      );
      const fixture = fixtureResult.rows[0];
      if (!fixture) return { ok: false, error: "Match not found for this organisation." };
      if (fixture.status === "bye") return { ok: false, error: "This is a bye, not a match." };

      const tournamentResult = await db.query<{ format: string; config: Record<string, unknown> }>(
        `select format, config from tournaments where id = $1`,
        [fixture.tournament_id],
      );
      const tournament = tournamentResult.rows[0];
      if (!tournament) return { ok: false, error: "Tournament not found." };
      const format = tournament.format;

      // Editing an earlier result would invalidate everything after it.
      if (fixture.status === "completed" || fixture.status === "awarded") {
        const later = await db.query<{ count: string }>(
          `select count(*)::text as count from fixtures
           where tournament_id = $1
             and (round > $2 or (round = $2 and match_no > $3))
             and status in ('completed','awarded')`,
          [fixture.tournament_id, fixture.round, fixture.match_no],
        );
        if (Number(later.rows[0]?.count ?? 0) > 0) {
          return {
            ok: false,
            error: "Later matches have already been played. Edit those results first.",
          };
        }
      }

      const penaltyHome = input.penaltyHome === null || input.penaltyHome === undefined
        ? null
        : intScore(input.penaltyHome);
      const penaltyAway = input.penaltyAway === null || input.penaltyAway === undefined
        ? null
        : intScore(input.penaltyAway);

      const teamIds = [fixture.home_team_id, fixture.away_team_id].filter(
        (id): id is string => Boolean(id),
      );
      if (teamIds.length !== 2) {
        return { ok: false, error: "Both teams must be known before recording a result." };
      }

      let penaltiesRequired = false;
      if (input.status === "completed") {
        if (TWO_LEGGED.has(format) && isBracketStage(fixture.stage)) {
          if (fixture.leg === 2) {
            const firstLegResult = await db.query<DbFixture>(
              `select id, status, home_team_id, away_team_id, home_score, away_score,
                      penalty_home, penalty_away
               from fixtures
               where tournament_id = $1 and stage = $2 and tie_no = $3 and leg = 1`,
              [fixture.tournament_id, fixture.stage, fixture.tie_no],
            );
            const firstLeg = firstLegResult.rows[0];
            if (!firstLeg || !["completed", "awarded"].includes(firstLeg.status)) {
              return {
                ok: false,
                error: "Record the first leg before the second leg.",
              };
            }
            penaltiesRequired = twoLeggedTieNeedsPenalties(firstLeg, {
              ...fixture,
              home_score: homeScore,
              away_score: awayScore,
            }, tournament.config);
          }
        } else if (isDecider(format, fixture.stage)) {
          penaltiesRequired = homeScore === awayScore;
        }
      }

      if (penaltiesRequired) {
        if (penaltyHome === null || penaltyAway === null) {
          return { ok: false, error: "This tie needs a penalty shoot-out score." };
        }
        if (penaltyHome === penaltyAway) {
          return { ok: false, error: "The penalty shoot-out must have a winner." };
        }
      }

      // Only players registered to either side may appear in the timeline.
      const registered = await db.query<{ player_id: string }>(
        `select player_id from registrations where tournament_id = $1 and team_id = any($2::uuid[])`,
        [fixture.tournament_id, teamIds],
      );
      const registeredIds = new Set(registered.rows.map((row) => row.player_id));

      for (const event of events) {
        if (!teamIds.includes(event.teamId)) {
          return { ok: false, error: "A match event points at a team outside this fixture." };
        }
        if (event.playerId && !registeredIds.has(event.playerId)) {
          return { ok: false, error: "A match event points at an unregistered player." };
        }
      }

      const inserted = await db.query<{ id: string }>(
        `insert into result_submissions (id, fixture_id, payload)
         values ($1,$2,$3::jsonb)
         on conflict (id) do nothing
         returning id`,
        [input.submissionId, fixture.id, JSON.stringify({ ...input, events })],
      );
      if (inserted.rows.length === 0) {
        return {
          ok: true,
          duplicate: true,
          fixture: {
            id: fixture.id,
            status: fixture.status,
            home_score: fixture.home_score ?? homeScore,
            away_score: fixture.away_score ?? awayScore,
            penalty_home: fixture.penalty_home,
            penalty_away: fixture.penalty_away,
          },
        };
      }

      await db.query(
        `update fixtures
         set home_score = $2, away_score = $3, penalty_home = $4, penalty_away = $5,
             status = $6, updated_at = now()
         where id = $1`,
        [
          fixture.id,
          homeScore,
          awayScore,
          penaltyHome,
          penaltyAway,
          input.status,
        ],
      );

      await db.query(`delete from match_events where fixture_id = $1`, [fixture.id]);
      for (const event of events) {
        await db.query(
          `insert into match_events (fixture_id, team_id, player_id, type, minute)
           values ($1,$2,$3,$4,$5)`,
          [
            fixture.id,
            event.teamId,
            event.playerId ?? null,
            event.type,
            event.minute ?? null,
          ],
        );
      }

      if (input.status === "completed") {
        await db.query(
          `update predictions
           set points = case
                 when home_score = $2 and away_score = $3 then 3
                 when sign(home_score - away_score) = sign($2::int - $3::int) then 1
                 else 0
               end,
               updated_at = now()
           where fixture_id = $1`,
          [fixture.id, homeScore, awayScore],
        );
      }

      if (BRACKET.has(format) || format === "LEAGUE_SPLIT" || format === "MULTI_GROUP_LEAGUE") {
        await recomputeProgression(db, fixture.tournament_id);
      }
      if (format === "SWISS") {
        await advanceSwiss(db, fixture.tournament_id);
      }

      await db.query(
        `insert into audit_events (actor_id, org_id, action, entity, entity_id, metadata)
         values ($1,$2,'result.recorded','fixture',$3,$4::jsonb)`,
        [
          input.userId,
          input.orgId,
          fixture.id,
          JSON.stringify({
            homeScore,
            awayScore,
            status: input.status,
            penaltyHome,
            penaltyAway,
            events: events.length,
            previous: fixture.status,
          }),
        ],
      );

      return {
        ok: true,
        fixture: {
          id: fixture.id,
          status: input.status,
          home_score: homeScore,
          away_score: awayScore,
          penalty_home: penaltyHome,
          penalty_away: penaltyAway,
        },
      };
    });
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not save the result.",
    };
  }
}

interface LegLike {
  home_team_id: string | null;
  away_team_id: string | null;
  home_score: number | null;
  away_score: number | null;
  penalty_home: number | null;
  penalty_away: number | null;
}

function twoLeggedTieNeedsPenalties(
  first: LegLike,
  second: LegLike,
  config: Record<string, unknown>,
): boolean {
  if (
    first.home_team_id === null ||
    first.away_team_id === null ||
    second.home_team_id === null ||
    second.away_team_id === null ||
    first.home_score === null ||
    first.away_score === null ||
    second.home_score === null ||
    second.away_score === null
  ) {
    return false;
  }

  const aggregateFirst = first.home_score + second.away_score;
  const aggregateSecond = first.away_score + second.home_score;
  if (aggregateFirst !== aggregateSecond) return false;

  if (config.awayGoals) {
    const firstAway = first.away_score;
    const secondAway = second.home_score;
    if (firstAway !== secondAway) return false;
  }

  return true;
}

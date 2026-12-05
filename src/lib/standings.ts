import type { FormatConfig, Tiebreaker } from "./format/types";

export interface StandingMatch {
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeScore: number | null;
  awayScore: number | null;
  status: string;
}

export interface TableRow {
  teamId: string;
  name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  position: number;
  form: Array<"W" | "D" | "L">;
}

export interface FairPlay {
  yellow: number;
  red: number;
}

interface InternalRow extends Omit<TableRow, "position" | "form"> {
  form: Array<"W" | "D" | "L">;
  fairPlay: number;
}

function isCounted(match: StandingMatch): match is StandingMatch & {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
} {
  return (
    (match.status === "completed" || match.status === "awarded") &&
    match.homeTeamId !== null &&
    match.awayTeamId !== null &&
    match.homeScore !== null &&
    match.awayScore !== null
  );
}

/**
 * Standings are always derived from results. Nothing here is persisted as a
 * counter — that is what keeps a table and a bracket from disagreeing.
 */
export function computeStandings(
  teams: Array<{ id: string; name: string }>,
  matches: StandingMatch[],
  config: Pick<FormatConfig, "pointsWin" | "pointsDraw" | "pointsLoss" | "tiebreakers">,
  fairPlay: Record<string, FairPlay> = {},
): TableRow[] {
  const rows = new Map<string, InternalRow>();
  for (const team of teams) {
    rows.set(team.id, {
      teamId: team.id,
      name: team.name,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
      form: [],
      fairPlay: 0,
    });
  }

  for (const match of matches) {
    if (!isCounted(match)) continue;
    const home = rows.get(match.homeTeamId);
    const away = rows.get(match.awayTeamId);
    if (!home || !away) continue;

    home.played += 1;
    away.played += 1;
    home.gf += match.homeScore;
    home.ga += match.awayScore;
    away.gf += match.awayScore;
    away.ga += match.homeScore;

    if (match.homeScore > match.awayScore) {
      home.won += 1;
      away.lost += 1;
      home.points += config.pointsWin;
      away.points += config.pointsLoss;
      home.form.push("W");
      away.form.push("L");
    } else if (match.homeScore < match.awayScore) {
      away.won += 1;
      home.lost += 1;
      away.points += config.pointsWin;
      home.points += config.pointsLoss;
      away.form.push("W");
      home.form.push("L");
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += config.pointsDraw;
      away.points += config.pointsDraw;
      home.form.push("D");
      away.form.push("D");
    }
  }

  for (const row of rows.values()) {
    row.gd = row.gf - row.ga;
    const card = fairPlay[row.teamId];
    row.fairPlay = card ? card.yellow + card.red * 3 : 0;
    row.form = row.form.slice(-5);
  }

  const sorted = [...rows.values()].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    return 0;
  });

  // Within each points band, apply the configured tie-breakers. Head-to-head
  // is computed from only the matches played between the tied teams.
  const result: InternalRow[] = [];
  let index = 0;
  while (index < sorted.length) {
    const band: InternalRow[] = [sorted[index]];
    index += 1;
    while (index < sorted.length && sorted[index].points === band[0].points) {
      band.push(sorted[index]);
      index += 1;
    }

    if (band.length > 1) {
      const bandIds = new Set(band.map((row) => row.teamId));
      const h2h = headToHead(bandIds, matches, config);
      band.sort((a, b) => compareTied(a, b, config.tiebreakers, h2h));
    }

    result.push(...band);
  }

  return result.map((row, i) => ({
    teamId: row.teamId,
    name: row.name,
    played: row.played,
    won: row.won,
    drawn: row.drawn,
    lost: row.lost,
    gf: row.gf,
    ga: row.ga,
    gd: row.gd,
    points: row.points,
    position: i + 1,
    form: row.form,
  }));
}

interface HeadToHeadRow {
  points: number;
  gd: number;
  gf: number;
}

function headToHead(
  ids: Set<string>,
  matches: StandingMatch[],
  config: Pick<FormatConfig, "pointsWin" | "pointsDraw" | "pointsLoss">,
): Map<string, HeadToHeadRow> {
  const table = new Map<string, HeadToHeadRow>();
  for (const id of ids) table.set(id, { points: 0, gd: 0, gf: 0 });

  for (const match of matches) {
    if (!isCounted(match)) continue;
    if (!ids.has(match.homeTeamId) || !ids.has(match.awayTeamId)) continue;
    const home = table.get(match.homeTeamId)!;
    const away = table.get(match.awayTeamId)!;

    home.gf += match.homeScore;
    home.gd += match.homeScore - match.awayScore;
    away.gf += match.awayScore;
    away.gd += match.awayScore - match.homeScore;

    if (match.homeScore > match.awayScore) {
      home.points += config.pointsWin;
      away.points += config.pointsLoss;
    } else if (match.homeScore < match.awayScore) {
      away.points += config.pointsWin;
      home.points += config.pointsLoss;
    } else {
      home.points += config.pointsDraw;
      away.points += config.pointsDraw;
    }
  }

  return table;
}

function compareTied(
  a: InternalRow,
  b: InternalRow,
  tiebreakers: Tiebreaker[],
  h2h: Map<string, HeadToHeadRow>,
): number {
  for (const key of tiebreakers) {
    let diff = 0;
    switch (key) {
      case "points":
        diff = b.points - a.points;
        break;
      case "goal_difference":
        diff = b.gd - a.gd;
        break;
      case "goals_for":
        diff = b.gf - a.gf;
        break;
      case "wins":
        diff = b.won - a.won;
        break;
      case "head_to_head":
        diff = (h2h.get(b.teamId)?.points ?? 0) - (h2h.get(a.teamId)?.points ?? 0);
        break;
      case "head_to_head_goal_difference":
        diff = (h2h.get(b.teamId)?.gd ?? 0) - (h2h.get(a.teamId)?.gd ?? 0);
        break;
      case "fair_play":
        diff = a.fairPlay - b.fairPlay; // fewer cards is better
        break;
      case "name":
        return a.name.localeCompare(b.name);
    }
    if (diff !== 0) return diff;
  }
  return a.name.localeCompare(b.name);
}

export interface EventRow {
  playerId: string | null;
  playerName: string | null;
  teamId: string;
  teamName: string;
  type: "goal" | "own_goal" | "assist" | "yellow" | "red";
}

export interface ScorerRow {
  playerId: string;
  playerName: string;
  teamId: string;
  teamName: string;
  goals: number;
  assists: number;
  yellow: number;
  red: number;
}

export function computeScorers(events: EventRow[]): ScorerRow[] {
  const map = new Map<string, ScorerRow>();

  for (const event of events) {
    if (!event.playerId || !event.playerName) continue;
    let row = map.get(event.playerId);
    if (!row) {
      row = {
        playerId: event.playerId,
        playerName: event.playerName,
        teamId: event.teamId,
        teamName: event.teamName,
        goals: 0,
        assists: 0,
        yellow: 0,
        red: 0,
      };
      map.set(event.playerId, row);
    }
    if (event.type === "goal") row.goals += 1;
    if (event.type === "assist") row.assists += 1;
    if (event.type === "yellow") row.yellow += 1;
    if (event.type === "red") row.red += 1;
  }

  return [...map.values()].sort(
    (a, b) =>
      b.goals - a.goals ||
      b.assists - a.assists ||
      a.playerName.localeCompare(b.playerName),
  );
}

export function predictionPoints(
  predictedHome: number,
  predictedAway: number,
  actualHome: number,
  actualAway: number,
): number {
  if (predictedHome === actualHome && predictedAway === actualAway) return 3;
  const predictedOutcome = Math.sign(predictedHome - predictedAway);
  const actualOutcome = Math.sign(actualHome - actualAway);
  return predictedOutcome === actualOutcome ? 1 : 0;
}

export interface WinnerFixture {
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeScore: number | null;
  awayScore: number | null;
  penaltyHome: number | null;
  penaltyAway: number | null;
  status: string;
}

/** The team that should advance from a knockout tie, or null if unresolved. */
export function winnerOf(fixture: WinnerFixture): string | null {
  if (fixture.status === "bye") return fixture.homeTeamId ?? fixture.awayTeamId;
  if (fixture.status !== "completed" && fixture.status !== "awarded") return null;
  if (fixture.homeTeamId === null || fixture.awayTeamId === null) return null;
  if (fixture.homeScore === null || fixture.awayScore === null) return null;

  if (fixture.homeScore > fixture.awayScore) return fixture.homeTeamId;
  if (fixture.homeScore < fixture.awayScore) return fixture.awayTeamId;

  if (
    fixture.penaltyHome !== null &&
    fixture.penaltyAway !== null &&
    fixture.penaltyHome !== fixture.penaltyAway
  ) {
    return fixture.penaltyHome > fixture.penaltyAway
      ? fixture.homeTeamId
      : fixture.awayTeamId;
  }

  return null;
}

export function isKnockoutDraw(fixture: WinnerFixture): boolean {
  return (
    fixture.status === "completed" &&
    fixture.homeScore !== null &&
    fixture.awayScore !== null &&
    fixture.homeScore === fixture.awayScore
  );
}

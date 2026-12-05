export type FormatCode =
  | "LEAGUE_SINGLE"
  | "LEAGUE_DOUBLE"
  | "LEAGUE_SPLIT"
  | "LEAGUE_PLAYOFFS"
  | "KNOCKOUT_SINGLE"
  | "KNOCKOUT_DOUBLE"
  | "KNOCKOUT_TWO_LEGGED"
  | "GROUP_KO"
  | "GROUP_KO_TWO_LEGGED"
  | "SWISS"
  | "MULTI_GROUP_LEAGUE"
  | "CUSTOM_MANUAL"
  | "FESTIVAL";

export type DrawMode = "seeded" | "random";

export type Tiebreaker =
  | "points"
  | "goal_difference"
  | "goals_for"
  | "head_to_head"
  | "head_to_head_goal_difference"
  | "wins"
  | "fair_play"
  | "name";

export interface TeamRef {
  id: string;
  name: string;
}

export interface FormatConfig {
  pointsWin: number;
  pointsDraw: number;
  pointsLoss: number;
  tiebreakers: Tiebreaker[];
  draw: DrawMode;
  doubleRound: boolean;
  groupSize: number;
  groupCount: number;
  qualifiersPerGroup: number;
  playoffTeams: number;
  splitPoint: number;
  swissRounds: number;
  awayGoals: boolean;
  overallFinal: boolean;
  walkoverScore: string;
  matchdayIntervalDays: number;
  kickoffTime: string;
  venue: string;
}

export const DEFAULT_FORMAT_CONFIG: FormatConfig = {
  pointsWin: 3,
  pointsDraw: 1,
  pointsLoss: 0,
  tiebreakers: ["points", "goal_difference", "goals_for", "wins", "name"],
  draw: "seeded",
  doubleRound: false,
  groupSize: 4,
  groupCount: 0,
  qualifiersPerGroup: 2,
  playoffTeams: 4,
  splitPoint: 0,
  swissRounds: 0,
  awayGoals: false,
  overallFinal: false,
  walkoverScore: "3-0",
  matchdayIntervalDays: 7,
  kickoffTime: "16:00",
  venue: "",
};

export interface GeneratedFixture {
  matchNo: number;
  round: number;
  stage: string;
  groupName: string | null;
  tieNo: number | null;
  leg: number | null;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeLabel: string | null;
  awayLabel: string | null;
  nextMatchNo: number | null;
  nextSlot: "home" | "away" | null;
  loserMatchNo: number | null;
  loserSlot: "home" | "away" | null;
  status: "scheduled" | "bye";
}

export interface GenerationResult {
  fixtures: GeneratedFixture[];
  warnings: string[];
}

export interface FormatStrategy {
  code: FormatCode;
  label: string;
  shortLabel: string;
  description: string;
  minTeams: number;
  maxTeams: number;
  usesTable: boolean;
  usesBracket: boolean;
  usesGroups: boolean;
  /** "single" for one table, "groups" for one table per group, "none" for no table. */
  tableMode: "single" | "groups" | "none";
  /** How the knockout portion should be drawn. */
  bracketMode: "none" | "single" | "double" | "two_legged";
  /** No fixtures are generated automatically; the organiser adds them. */
  manual?: boolean;
  generate(teams: TeamRef[], config: FormatConfig): GenerationResult;
}

export function normaliseConfig(partial?: Partial<FormatConfig> | null): FormatConfig {
  const merged = { ...DEFAULT_FORMAT_CONFIG, ...(partial ?? {}) };
  return {
    ...merged,
    pointsWin: Number.isFinite(merged.pointsWin) ? merged.pointsWin : 3,
    pointsDraw: Number.isFinite(merged.pointsDraw) ? merged.pointsDraw : 1,
    pointsLoss: Number.isFinite(merged.pointsLoss) ? merged.pointsLoss : 0,
    groupSize: Math.max(2, Math.min(8, Number(merged.groupSize) || 4)),
    groupCount: Math.max(0, Number(merged.groupCount) || 0),
    qualifiersPerGroup: Math.max(1, Math.min(4, Number(merged.qualifiersPerGroup) || 2)),
    playoffTeams: Math.max(2, Math.min(16, Number(merged.playoffTeams) || 4)),
    splitPoint: Math.max(0, Number(merged.splitPoint) || 0),
    swissRounds: Math.max(0, Number(merged.swissRounds) || 0),
    matchdayIntervalDays: Math.max(1, Number(merged.matchdayIntervalDays) || 7),
  };
}

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const LEAGUE_FORMATS = new Set<string>([
  "LEAGUE_SINGLE",
  "LEAGUE_DOUBLE",
  "LEAGUE_SPLIT",
  "LEAGUE_PLAYOFFS",
  "MULTI_GROUP_LEAGUE",
  "SWISS",
  "FESTIVAL",
  "CUSTOM_MANUAL",
]);

export function isLeagueLike(format: string): boolean {
  return LEAGUE_FORMATS.has(format);
}

export function isBracketStage(stage: string): boolean {
  return stage === "gf" || stage === "playoff" || /^R\d+$/.test(stage);
}

export function stageRound(stage: string): number {
  const match = /^R(\d+)$/.exec(stage);
  return match ? Number(match[1]) : 0;
}

export function roundLabel(
  round: number,
  total: number,
  format: string,
  stage?: string | null,
): string {
  if (stage === "group") return `Group matchday ${round}`;
  if (stage === "swiss") return `Swiss round ${round}`;
  if (stage === "split") return `Split matchday ${round}`;
  if (stage === "final") return "Overall final";
  if (stage === "gf") return "Grand final";
  if (stage === "wb") return `Winners round ${round}`;
  if (stage === "lb") return `Losers round ${round}`;
  if (stage === "league" || isLeagueLike(format)) return `Matchday ${round}`;
  if (stage && /^R\d+$/.test(stage)) {
    return knockoutLabel(stageRound(stage), total);
  }
  if (stage === "playoff") return knockoutLabel(round, total);
  return knockoutLabel(round, total);
}

function knockoutLabel(round: number, total: number): string {
  const remaining = total - round + 1;
  if (remaining <= 1) return "Final";
  if (remaining === 2) return "Semi-finals";
  if (remaining === 3) return "Quarter-finals";
  return `Round of ${2 ** remaining}`;
}

export function totalRounds(teamCount: number, format: string, config?: Partial<FormatConfig>): number {
  const n = Math.max(2, teamCount);
  if (format === "LEAGUE_SINGLE" || format === "LEAGUE_DOUBLE" || format === "LEAGUE_SPLIT" || format === "FESTIVAL" || format === "CUSTOM_MANUAL") {
    const slots = n % 2 === 0 ? n : n + 1;
    return (slots - 1) * (format === "LEAGUE_DOUBLE" ? 2 : 1);
  }
  if (format === "LEAGUE_PLAYOFFS") {
    const slots = n % 2 === 0 ? n : n + 1;
    return slots - 1 + Math.log2(Math.max(2, nextPowerOfTwo(config?.playoffTeams ?? 4)));
  }
  if (format === "SWISS") {
    return Math.max(3, config?.swissRounds || Math.ceil(Math.log2(n)) + 1);
  }
  if (format === "MULTI_GROUP_LEAGUE") {
    const size = config?.groupSize ?? 4;
    const groups = Math.max(2, Math.ceil(n / size));
    const groupRounds = Math.max(...Array.from({ length: groups }, (_, i) => {
      const count = Math.ceil(n / groups) + (i < n % groups ? 1 : 0);
      return (count % 2 === 0 ? count : count + 1) - 1;
    }));
    return groupRounds + (config?.overallFinal ? 1 : 0);
  }
  if (format === "GROUP_KO" || format === "GROUP_KO_TWO_LEGGED") {
    const size = config?.groupSize ?? 4;
    const groups = Math.max(2, Math.ceil(n / size));
    const groupRounds = (size % 2 === 0 ? size : size + 1) - 1;
    const qualifiers = groups * (config?.qualifiersPerGroup ?? 2);
    const bracketRounds = Math.log2(nextPowerOfTwo(qualifiers));
    return groupRounds + bracketRounds * (format === "GROUP_KO_TWO_LEGGED" ? 2 : 1);
  }
  if (format === "KNOCKOUT_DOUBLE") {
    const size = nextPowerOfTwo(n);
    return Math.log2(size) + 1;
  }
  if (format === "KNOCKOUT_TWO_LEGGED") {
    return Math.log2(nextPowerOfTwo(n)) * 2;
  }
  return Math.log2(nextPowerOfTwo(n));
}

export function nextPowerOfTwo(value: number): number {
  return 2 ** Math.max(0, Math.ceil(Math.log2(Math.max(2, value))));
}

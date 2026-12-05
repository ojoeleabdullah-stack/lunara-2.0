import {
  type FormatConfig,
  type FormatStrategy,
  type GeneratedFixture,
  type GenerationResult,
  type TeamRef,
  nextPowerOfTwo,
  shuffle,
} from "./types";

const BYE = "__bye__";

interface Slot {
  team: TeamRef | null;
  label?: string | null;
}

interface RoundRobinOptions {
  startMatchNo?: number;
  startRound?: number;
  stage?: string;
  groupName?: string | null;
  doubleRound?: boolean;
}

/**
 * Circle-method pairings. Every returned round is a full set of pairs; an odd
 * number of slots receives a rotating bye. The first slot is fixed.
 */
export function roundRobinRounds(slotCount: number): Array<Array<[number, number]>> {
  const slots = Array.from({ length: slotCount }, (_, index) => index);
  if (slots.length % 2 === 1) slots.push(-1);
  const n = slots.length;
  const rounds: Array<Array<[number, number]>> = [];

  for (let r = 0; r < n - 1; r++) {
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < n / 2; i++) {
      const a = slots[i];
      const b = slots[n - 1 - i];
      if (a < 0 || b < 0) continue;
      pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    const last = slots.pop();
    if (last !== undefined) slots.splice(1, 0, last);
  }

  return rounds;
}

function roundRobinFixtures(slots: Slot[], options: RoundRobinOptions = {}): GeneratedFixture[] {
  const {
    startMatchNo = 1,
    startRound = 1,
    stage = "league",
    groupName = null,
    doubleRound = false,
  } = options;

  const fixtures: GeneratedFixture[] = [];
  let matchNo = startMatchNo;
  const rounds = roundRobinRounds(slots.length);

  const buildLeg = (roundOffset: number, reverse: boolean) => {
    rounds.forEach((pairs, r) => {
      for (const [aIndex, bIndex] of pairs) {
        const a = slots[aIndex];
        const b = slots[bIndex];
        if (!a?.team && !b?.team && !a?.label && !b?.label) continue;
        const home = reverse ? b : a;
        const away = reverse ? a : b;
        fixtures.push({
          matchNo: matchNo++,
          round: startRound + roundOffset + r,
          stage,
          groupName,
          tieNo: null,
          leg: null,
          homeTeamId: home?.team?.id ?? null,
          awayTeamId: away?.team?.id ?? null,
          homeLabel: home?.team?.name ?? home?.label ?? null,
          awayLabel: away?.team?.name ?? away?.label ?? null,
          nextMatchNo: null,
          nextSlot: null,
          loserMatchNo: null,
          loserSlot: null,
          status: "scheduled",
        });
      }
    });
  };

  buildLeg(0, false);
  if (doubleRound) buildLeg(rounds.length, true);

  return fixtures;
}

function teamSlots(teams: TeamRef[]): Slot[] {
  return teams.map((team) => ({ team }));
}

function leagueFixtures(
  teams: TeamRef[],
  config: FormatConfig,
  doubleRound: boolean,
  options: { startRound?: number; stage?: string } = {},
): GenerationResult {
  const order = config.draw === "random" ? shuffle(teams) : [...teams];
  const warnings: string[] = [];
  if (order.length % 2 === 1) {
    warnings.push("Odd team count: one team rests each matchday.");
  }

  const fixtures = roundRobinFixtures(teamSlots(order), {
    doubleRound,
    startRound: options.startRound ?? 1,
    stage: options.stage ?? "league",
  });

  return { fixtures, warnings };
}

/** Standard bracket seed order: 1 v 8, 4 v 5, 2 v 7, 3 v 6 for an 8-slot bracket. */
export function seedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const sum = order.length * 2 + 1;
    const next: number[] = [];
    for (const seed of order) {
      next.push(seed);
      next.push(sum - seed);
    }
    order = next;
  }
  return order;
}

function bracketLayout(size: number, startMatchNo: number, startRound: number) {
  const rounds = Math.log2(size);
  const counts: number[] = [];
  for (let r = 1; r <= rounds; r++) counts.push(size / 2 ** r);

  const starts: number[] = [];
  let nextNo = startMatchNo;
  for (const count of counts) {
    starts.push(nextNo);
    nextNo += count;
  }

  return { rounds, counts, starts };
}

interface BracketOptions {
  startMatchNo?: number;
  startRound?: number;
  draw?: "seeded" | "random";
}

/**
 * A single-elimination bracket. First-round slots may be null (a bye) or
 * labelled TBD slots for group/playoff qualification.
 */
function bracketFixtures(
  slots: Slot[],
  options: BracketOptions = {},
): GenerationResult {
  const { startMatchNo = 1, startRound = 1, draw = "seeded" } = options;
  const teamOrder = slots.map((slot) => slot.team);
  const size = nextPowerOfTwo(Math.max(2, slots.length || 2));
  const seeded = draw === "random" ? shuffle(slots) : slots;
  const padded: Slot[] = [...seeded];
  while (padded.length < size) padded.push({ team: null });
  const order = draw === "random" ? seeded : padded;
  const { rounds, counts, starts } = bracketLayout(size, startMatchNo, startRound);

  const fixtures: GeneratedFixture[] = [];
  for (let r = 1; r <= rounds; r++) {
    for (let m = 0; m < counts[r - 1]; m++) {
      const firstRound = r === 1;
      const home = firstRound ? order[m * 2] : null;
      const away = firstRound ? order[m * 2 + 1] : null;
      const nextMatchNo = r < rounds ? starts[r] + Math.floor(m / 2) : null;
      const nextSlot = r < rounds ? (m % 2 === 0 ? "home" : "away") : null;

      fixtures.push({
        matchNo: starts[r - 1] + m,
        round: startRound + r - 1,
        stage: `R${r}`,
        groupName: null,
        tieNo: null,
        leg: null,
        homeTeamId: home?.team?.id ?? null,
        awayTeamId: away?.team?.id ?? null,
        homeLabel: home?.team?.name ?? home?.label ?? null,
        awayLabel: away?.team?.name ?? away?.label ?? null,
        nextMatchNo,
        nextSlot,
        loserMatchNo: null,
        loserSlot: null,
        status: "scheduled",
      });
    }
  }

  applyFirstRoundByes(fixtures, startMatchNo);

  const byes = fixtures.filter((fixture) => fixture.status === "bye").length;
  const warnings: string[] = [];
  if (byes > 0) warnings.push(`${byes} first-round byes awarded to the top seeds.`);
  if (teamOrder.length && teamOrder.length < size) {
    warnings.push(`${size - teamOrder.length} bracket slots are empty.`);
  }

  return { fixtures, warnings };
}

function applyFirstRoundByes(fixtures: GeneratedFixture[], startMatchNo: number) {
  const byMatchNo = new Map(fixtures.map((fixture) => [fixture.matchNo, fixture]));
  const firstRound = fixtures.filter((fixture) => fixture.stage === "R1");
  for (const fixture of firstRound) {
    const home = fixture.homeTeamId;
    const away = fixture.awayTeamId;
    if ((home && !away) || (!home && away)) {
      fixture.status = "bye";
      const winner = home ?? away;
      const next = fixture.nextMatchNo ? byMatchNo.get(fixture.nextMatchNo) : null;
      if (next && winner) {
        if (fixture.nextSlot === "home") next.homeTeamId = winner;
        else if (fixture.nextSlot === "away") next.awayTeamId = winner;
      }
    }
  }
  void startMatchNo;
}

function seededSlots(teams: TeamRef[], size: number, draw: "seeded" | "random"): Slot[] {
  const order = draw === "random" ? shuffle(teams) : [...teams];
  return seedOrder(size).map((seed) => ({ team: order[seed - 1] ?? null }));
}

function generateKnockout(teams: TeamRef[], config: FormatConfig): GenerationResult {
  if (teams.length < 2) throw new Error("A knockout needs at least 2 teams.");
  if (teams.length > 64) throw new Error("A knockout can hold at most 64 teams in the pilot.");

  const size = nextPowerOfTwo(teams.length);
  const slots = seededSlots(teams, size, config.draw);
  return bracketFixtures(slots, {
    startMatchNo: 1,
    startRound: 1,
    draw: "seeded",
  });
}

function generateDoubleElimination(teams: TeamRef[], config: FormatConfig): GenerationResult {
  if (teams.length < 4) throw new Error("Double elimination needs at least 4 teams.");
  if (teams.length > 32) throw new Error("Double elimination supports at most 32 teams.");

  const size = nextPowerOfTwo(teams.length);
  const slots = seededSlots(teams, size, config.draw);
  const rounds = Math.log2(size);
  const fixtures: GeneratedFixture[] = [];

  const wbStarts: number[] = [];
  let nextNo = 1;
  for (let r = 1; r <= rounds; r++) {
    wbStarts.push(nextNo);
    nextNo += size / 2 ** r;
  }

  const lbRounds = 2 * (rounds - 1);
  const lbStarts: number[] = [];
  for (let r = 1; r <= lbRounds; r++) {
    lbStarts.push(nextNo);
    nextNo += size / 2 ** (Math.ceil(r / 2) + 1);
  }
  const gfNo = nextNo;

  // Winners bracket.
  const wbMatchNo = new Map<string, number>();
  for (let r = 1; r <= rounds; r++) {
    const count = size / 2 ** r;
    for (let m = 0; m < count; m++) {
      const matchNo = wbStarts[r - 1] + m;
      wbMatchNo.set(`${r}:${m}`, matchNo);
      const firstRound = r === 1;
      const home = firstRound ? slots[m * 2] : null;
      const away = firstRound ? slots[m * 2 + 1] : null;
      const nextMatchNo = r < rounds ? wbStarts[r] + Math.floor(m / 2) : gfNo;
      const nextSlot = r < rounds ? (m % 2 === 0 ? "home" : "away") : "home";
      const loserMatchNo =
        r === 1
          ? lbStarts[0] + Math.floor(m / 2)
          : r < rounds
            ? lbStarts[2 * (r - 1) - 1] + m
            : lbStarts[lbRounds - 1];
      const loserSlot: "home" | "away" = r === 1 ? (m % 2 === 0 ? "home" : "away") : "away";

      fixtures.push({
        matchNo,
        round: r,
        stage: "wb",
        groupName: null,
        tieNo: null,
        leg: null,
        homeTeamId: home?.team?.id ?? null,
        awayTeamId: away?.team?.id ?? null,
        homeLabel: home?.team?.name ?? null,
        awayLabel: away?.team?.name ?? null,
        nextMatchNo,
        nextSlot,
        loserMatchNo,
        loserSlot,
        status: "scheduled",
      });
    }
  }

  // Losers bracket. Major rounds pair losers/winners; minor rounds meet the
  // teams dropping out of the winners bracket.
  for (let r = 1; r <= lbRounds; r++) {
    const major = r % 2 === 1;
    const k = Math.ceil(r / 2);
    const count = size / 2 ** (k + 1);
    for (let m = 0; m < count; m++) {
      const matchNo = lbStarts[r - 1] + m;
      let nextMatchNo: number | null = null;
      let nextSlot: "home" | "away" | null = null;
      if (r < lbRounds) {
        if (major) {
          nextMatchNo = lbStarts[r] + m;
          nextSlot = "home";
        } else {
          nextMatchNo = lbStarts[r] + Math.floor(m / 2);
          nextSlot = m % 2 === 0 ? "home" : "away";
        }
      } else {
        nextMatchNo = gfNo;
        nextSlot = "away";
      }

      fixtures.push({
        matchNo,
        round: rounds + r,
        stage: "lb",
        groupName: null,
        tieNo: null,
        leg: null,
        homeTeamId: null,
        awayTeamId: null,
        homeLabel: `Losers round ${r}`,
        awayLabel: `Losers round ${r}`,
        nextMatchNo,
        nextSlot,
        loserMatchNo: null,
        loserSlot: null,
        status: "scheduled",
      });
    }
  }

  fixtures.push({
    matchNo: gfNo,
    round: rounds + lbRounds + 1,
    stage: "gf",
    groupName: null,
    tieNo: null,
    leg: null,
    homeTeamId: null,
    awayTeamId: null,
    homeLabel: "Winners bracket champion",
    awayLabel: "Losers bracket champion",
    nextMatchNo: null,
    nextSlot: null,
    loserMatchNo: null,
    loserSlot: null,
    status: "scheduled",
  });

  applyFirstRoundByes(fixtures, 1);

  const warnings: string[] = [];
  if (teams.length < size) {
    warnings.push(`${size - teams.length} byes in the winners bracket.`);
  }

  return { fixtures, warnings };
}

function twoLeggedBracketPlan(
  slots: Slot[],
  options: {
    startMatchNo?: number;
    startRound?: number;
  } = {},
): GenerationResult {
  const { startMatchNo = 1, startRound = 1 } = options;
  const size = nextPowerOfTwo(Math.max(2, slots.length || 2));
  const padded: Slot[] = [...slots];
  while (padded.length < size) padded.push({ team: null });

  const rounds = Math.log2(size);
  const counts: number[] = [];
  for (let r = 1; r <= rounds; r++) counts.push(size / 2 ** r);

  const starts: number[] = [];
  let nextNo = startMatchNo;
  for (const count of counts) {
    starts.push(nextNo);
    nextNo += count * 2;
  }

  const fixtures: GeneratedFixture[] = [];
  for (let r = 1; r <= rounds; r++) {
    for (let m = 0; m < counts[r - 1]; m++) {
      const firstRound = r === 1;
      const home = firstRound ? padded[m * 2] : null;
      const away = firstRound ? padded[m * 2 + 1] : null;
      const nextMatchNo = r < rounds ? starts[r] + Math.floor(m / 2) * 2 : null;
      const nextSlot = r < rounds ? (m % 2 === 0 ? "home" : "away") : null;
      const legOneNo = starts[r - 1] + m * 2;
      const legTwoNo = legOneNo + 1;
      const round = startRound + (r - 1) * 2;

      fixtures.push(
        {
          matchNo: legOneNo,
          round,
          stage: `R${r}`,
          groupName: null,
          tieNo: m + 1,
          leg: 1,
          homeTeamId: home?.team?.id ?? null,
          awayTeamId: away?.team?.id ?? null,
          homeLabel: home?.team?.name ?? home?.label ?? null,
          awayLabel: away?.team?.name ?? away?.label ?? null,
          nextMatchNo: null,
          nextSlot: null,
          loserMatchNo: null,
          loserSlot: null,
          status: "scheduled",
        },
        {
          matchNo: legTwoNo,
          round: round + 1,
          stage: `R${r}`,
          groupName: null,
          tieNo: m + 1,
          leg: 2,
          homeTeamId: away?.team?.id ?? null,
          awayTeamId: home?.team?.id ?? null,
          homeLabel: away?.team?.name ?? away?.label ?? null,
          awayLabel: home?.team?.name ?? home?.label ?? null,
          nextMatchNo,
          nextSlot,
          loserMatchNo: null,
          loserSlot: null,
          status: "scheduled",
        },
      );
    }
  }

  applyTwoLeggedByes(fixtures);

  const warnings: string[] = [];
  if (slots.filter((slot) => slot.team).length < size) {
    warnings.push(`${size - slots.filter((slot) => slot.team).length} bracket slots are empty.`);
  }
  return { fixtures, warnings };
}

function applyTwoLeggedByes(fixtures: GeneratedFixture[]) {
  const byMatchNo = new Map(fixtures.map((fixture) => [fixture.matchNo, fixture]));
  const firstRoundLegs = fixtures.filter((fixture) => fixture.stage === "R1" && fixture.leg === 1);
  for (const legOne of firstRoundLegs) {
    const home = legOne.homeTeamId;
    const away = legOne.awayTeamId;
    if ((home && !away) || (!home && away)) {
      const winner = home ?? away;
      const legTwo = fixtures.find(
        (fixture) =>
          fixture.stage === "R1" &&
          fixture.tieNo === legOne.tieNo &&
          fixture.leg === 2,
      );
      legOne.status = "bye";
      if (legTwo) {
        legTwo.status = "bye";
        const next = legTwo.nextMatchNo ? byMatchNo.get(legTwo.nextMatchNo) : null;
        if (next && winner) {
          if (legTwo.nextSlot === "home") next.homeTeamId = winner;
          else if (legTwo.nextSlot === "away") next.awayTeamId = winner;
        }
      }
    }
  }
}

function generateTwoLegged(teams: TeamRef[], config: FormatConfig): GenerationResult {
  if (teams.length < 2) throw new Error("A two-legged knockout needs at least 2 teams.");
  if (teams.length > 64) throw new Error("A two-legged knockout supports at most 64 teams.");
  const size = nextPowerOfTwo(teams.length);
  const slots = seededSlots(teams, size, config.draw);
  return twoLeggedBracketPlan(slots, { startMatchNo: 1, startRound: 1 });
}

interface GroupPlan {
  groupName: string;
  teams: TeamRef[];
}

export function allocateGroups(teams: TeamRef[], groupSize: number): GroupPlan[] {
  const size = Math.max(2, Math.min(8, groupSize || 4));
  const groupCount = Math.max(2, Math.ceil(teams.length / size));
  const groups: GroupPlan[] = Array.from({ length: groupCount }, (_, index) => ({
    groupName: String.fromCharCode(65 + index),
    teams: [],
  }));

  teams.forEach((team, index) => {
    groups[index % groupCount].teams.push(team);
  });

  return groups.filter((group) => group.teams.length > 0);
}

/** Labels for the first knockout round of a group competition, in bracket order. */
export function groupQualifierSlots(
  groupCount: number,
  qualifiersPerGroup: number,
  bracketSize: number,
): Array<{ group: number; rank: number } | null> {
  const seeds: Array<{ group: number; rank: number }> = [];
  for (let rank = 1; rank <= qualifiersPerGroup; rank++) {
    for (let group = 0; group < groupCount; group++) {
      seeds.push({ group, rank });
    }
  }
  return seedOrder(bracketSize).map((seed) => seeds[seed - 1] ?? null);
}

export function playoffSlots(
  teamCount: number,
  playoffTeams: number,
  bracketSize: number,
): Array<number | null> {
  const seeds = Array.from(
    { length: Math.min(playoffTeams, teamCount) },
    (_, index) => index + 1,
  );
  return seedOrder(bracketSize).map((seed) => seeds[seed - 1] ?? null);
}

function generateGroupKo(
  teams: TeamRef[],
  config: FormatConfig,
  twoLegged: boolean,
): GenerationResult {
  if (teams.length < 4) throw new Error("A group competition needs at least 4 teams.");
  if (teams.length > 64) throw new Error("A group competition supports at most 64 teams.");

  const groups = allocateGroups(teams, config.groupSize);
  const groupRounds = Math.max(
    ...groups.map((group) => roundRobinRounds(group.teams.length).length),
  );
  const fixtures: GeneratedFixture[] = [];
  let matchNo = 1;

  for (const group of groups) {
    const groupFixtures = roundRobinFixtures(teamSlots(group.teams), {
      startMatchNo: matchNo,
      startRound: 1,
      stage: "group",
      groupName: group.groupName,
    });
    fixtures.push(...groupFixtures);
    matchNo += groupFixtures.length;
  }

  const qualifiers = groups.length * config.qualifiersPerGroup;
  const bracketSize = nextPowerOfTwo(qualifiers);
  const slots = groupQualifierSlots(groups.length, config.qualifiersPerGroup, bracketSize).map(
    (qualifier) => ({
      team: null,
      label: qualifier
        ? `Group ${String.fromCharCode(65 + qualifier.group)} ${qualifier.rank === 1 ? "winner" : `#${qualifier.rank}`}`
        : null,
    }),
  );

  const bracket = twoLegged
    ? twoLeggedBracketPlan(slots, {
        startMatchNo: matchNo,
        startRound: groupRounds + 1,
      })
    : bracketFixtures(slots, {
        startMatchNo: matchNo,
        startRound: groupRounds + 1,
      });

  fixtures.push(...bracket.fixtures);

  return {
    fixtures,
    warnings: [
      `${groups.length} groups of ${config.groupSize}. Top ${config.qualifiersPerGroup} advance.`,
    ],
  };
}

function generateLeagueSplit(teams: TeamRef[], config: FormatConfig): GenerationResult {
  if (teams.length < 4) throw new Error("A split league needs at least 4 teams.");

  const regular = leagueFixtures(teams, config, false, { stage: "league" });
  const regularRounds = Math.max(...regular.fixtures.map((fixture) => fixture.round), 0);
  const splitPoint = config.splitPoint > 0 ? config.splitPoint : Math.ceil(teams.length / 2);
  const topCount = Math.max(2, Math.min(teams.length - 2, splitPoint));
  const bottomCount = teams.length - topCount;

  const groups = [
    { name: "Championship", count: topCount },
    { name: "Relegation", count: bottomCount },
  ];
  let matchNo = regular.fixtures.length + 1;
  const splitFixtures: GeneratedFixture[] = [];

  for (const group of groups) {
    const slots: Slot[] = Array.from({ length: group.count }, (_, index) => ({
      team: null,
      label: `${group.name} ${index + 1}`,
    }));
    const fixtures = roundRobinFixtures(slots, {
      startMatchNo: matchNo,
      startRound: regularRounds + 1,
      stage: "split",
      groupName: group.name,
    });
    splitFixtures.push(...fixtures);
    matchNo += fixtures.length;
  }

  return {
    fixtures: [...regular.fixtures, ...splitFixtures],
    warnings: [
      `Regular season, then a ${topCount}-team championship and ${bottomCount}-team relegation split.`,
    ],
  };
}

function generateLeaguePlayoffs(teams: TeamRef[], config: FormatConfig): GenerationResult {
  if (teams.length < 4) throw new Error("League play-offs need at least 4 teams.");

  const regular = leagueFixtures(teams, config, false, { stage: "league" });
  const regularRounds = Math.max(...regular.fixtures.map((fixture) => fixture.round), 0);
  const bracketSize = nextPowerOfTwo(Math.min(config.playoffTeams, teams.length));
  const slots = playoffSlots(teams.length, config.playoffTeams, bracketSize).map((position) => ({
    team: null,
    label: position ? `League #${position}` : null,
  }));

  const bracket = bracketFixtures(slots, {
    startMatchNo: regular.fixtures.length + 1,
    startRound: regularRounds + 1,
  });

  return {
    fixtures: [...regular.fixtures, ...bracket.fixtures],
    warnings: [
      `Top ${Math.min(config.playoffTeams, teams.length)} enter the play-offs after the league.`,
    ],
  };
}

function generateMultiGroup(teams: TeamRef[], config: FormatConfig): GenerationResult {
  if (teams.length < 4) throw new Error("A multi-group league needs at least 4 teams.");
  const groups = allocateGroups(teams, config.groupSize);
  const fixtures: GeneratedFixture[] = [];
  let matchNo = 1;
  let groupRounds = 0;

  for (const group of groups) {
    const groupFixtures = roundRobinFixtures(teamSlots(group.teams), {
      startMatchNo: matchNo,
      startRound: 1,
      stage: "group",
      groupName: group.groupName,
    });
    fixtures.push(...groupFixtures);
    groupRounds = Math.max(groupRounds, roundRobinRounds(group.teams.length).length);
    matchNo += groupFixtures.length;
  }

  const warnings = [`${groups.length} parallel leagues, one table per group.`];

  if (config.overallFinal) {
    fixtures.push({
      matchNo,
      round: groupRounds + 1,
      stage: "final",
      groupName: null,
      tieNo: null,
      leg: null,
      homeTeamId: null,
      awayTeamId: null,
      homeLabel: "Group winner",
      awayLabel: "Group winner",
      nextMatchNo: null,
      nextSlot: null,
      loserMatchNo: null,
      loserSlot: null,
      status: "scheduled",
    });
    warnings.push("An overall final between the two best group winners.");
  }

  return { fixtures, warnings };
}

function generateSwiss(teams: TeamRef[], config: FormatConfig): GenerationResult {
  if (teams.length < 4) throw new Error("Swiss needs at least 4 teams.");
  if (teams.length > 64) throw new Error("Swiss supports at most 64 teams.");

  const order = config.draw === "random" ? shuffle(teams) : [...teams];
  const rounds = Math.max(
    3,
    config.swissRounds || Math.ceil(Math.log2(order.length)) + 1,
  );
  const fixtures = swissRoundFixtures(order, 1, 1, []);
  return {
    fixtures,
    warnings: [
      `Swiss system, ${rounds} rounds. Later rounds are paired automatically as results arrive.`,
    ],
  };
}

/**
 * Pair a Swiss round by current standings. Teams already paired are not paired
 * again unless there is no alternative. The final unpaired team receives a bye.
 */
export function swissRoundFixtures(
  teams: TeamRef[],
  round: number,
  startMatchNo: number,
  playedPairs: Array<[string, string]>,
  standings?: Array<{ teamId: string; points: number; gd: number; gf: number; name: string }>,
): GeneratedFixture[] {
  const rank = new Map(standings?.map((row) => [row.teamId, row]) ?? []);
  const ordered = [...teams].sort((a, b) => {
    const left = rank.get(a.id);
    const right = rank.get(b.id);
    if (!left || !right) return a.name.localeCompare(b.name);
    return (
      right.points - left.points ||
      right.gd - left.gd ||
      right.gf - left.gf ||
      left.name.localeCompare(right.name)
    );
  });

  const played = new Set(
    playedPairs.map(([a, b]) => (a < b ? `${a}|${b}` : `${b}|${a}`)),
  );
  const remaining = [...ordered];
  const fixtures: GeneratedFixture[] = [];
  let matchNo = startMatchNo;

  while (remaining.length > 0) {
    const home = remaining.shift()!;
    if (remaining.length === 0) {
      fixtures.push({
        matchNo,
        round,
        stage: "swiss",
        groupName: null,
        tieNo: null,
        leg: null,
        homeTeamId: home.id,
        awayTeamId: null,
        homeLabel: home.name,
        awayLabel: null,
        nextMatchNo: null,
        nextSlot: null,
        loserMatchNo: null,
        loserSlot: null,
        status: "bye",
      });
      matchNo += 1;
      continue;
    }

    let index = remaining.findIndex((candidate) => {
      const key = home.id < candidate.id ? `${home.id}|${candidate.id}` : `${candidate.id}|${home.id}`;
      return !played.has(key);
    });
    if (index === -1) index = 0;
    const away = remaining.splice(index, 1)[0];
    fixtures.push({
      matchNo,
      round,
      stage: "swiss",
      groupName: null,
      tieNo: null,
      leg: null,
      homeTeamId: home.id,
      awayTeamId: away.id,
      homeLabel: home.name,
      awayLabel: away.name,
      nextMatchNo: null,
      nextSlot: null,
      loserMatchNo: null,
      loserSlot: null,
      status: "scheduled",
    });
    matchNo += 1;
  }

  return fixtures;
}

export function allocationGroups(teams: TeamRef[], config: FormatConfig): GroupPlan[] {
  return allocateGroups(teams, config.groupSize);
}

export const leagueSingleStrategy: FormatStrategy = {
  code: "LEAGUE_SINGLE",
  label: "League (single round-robin)",
  shortLabel: "League single",
  description: "Every team plays every other team once. The table decides the winner.",
  minTeams: 2,
  maxTeams: 32,
  usesTable: true,
  usesBracket: false,
  usesGroups: false,
  tableMode: "single",
  bracketMode: "none",
  generate: (teams, config) => leagueFixtures(teams, config, config.doubleRound),
};

export const leagueDoubleStrategy: FormatStrategy = {
  code: "LEAGUE_DOUBLE",
  label: "League (double round-robin)",
  shortLabel: "League double",
  description: "Every team plays every other team home and away.",
  minTeams: 2,
  maxTeams: 32,
  usesTable: true,
  usesBracket: false,
  usesGroups: false,
  tableMode: "single",
  bracketMode: "none",
  generate: (teams, config) => leagueFixtures(teams, config, true),
};

export const leagueSplitStrategy: FormatStrategy = {
  code: "LEAGUE_SPLIT",
  label: "Split league",
  shortLabel: "League split",
  description: "A regular season, then a championship and relegation split with points carried.",
  minTeams: 4,
  maxTeams: 32,
  usesTable: true,
  usesBracket: false,
  usesGroups: false,
  tableMode: "single",
  bracketMode: "none",
  generate: generateLeagueSplit,
};

export const leaguePlayoffsStrategy: FormatStrategy = {
  code: "LEAGUE_PLAYOFFS",
  label: "League + play-offs",
  shortLabel: "League play-offs",
  description: "Round-robin regular season, then the top teams enter a knockout play-off.",
  minTeams: 4,
  maxTeams: 32,
  usesTable: true,
  usesBracket: true,
  usesGroups: false,
  tableMode: "single",
  bracketMode: "single",
  generate: generateLeaguePlayoffs,
};

export const knockoutStrategy: FormatStrategy = {
  code: "KNOCKOUT_SINGLE",
  label: "Knockout (single elimination)",
  shortLabel: "Knockout single",
  description: "Lose once and you are out. Byes go to the top seeds.",
  minTeams: 2,
  maxTeams: 64,
  usesTable: false,
  usesBracket: true,
  usesGroups: false,
  tableMode: "none",
  bracketMode: "single",
  generate: generateKnockout,
};

export const knockoutDoubleStrategy: FormatStrategy = {
  code: "KNOCKOUT_DOUBLE",
  label: "Knockout (double elimination)",
  shortLabel: "Knockout double",
  description: "One loss drops you into the losers bracket. Win the grand final to take it all.",
  minTeams: 4,
  maxTeams: 32,
  usesTable: false,
  usesBracket: true,
  usesGroups: false,
  tableMode: "none",
  bracketMode: "double",
  generate: generateDoubleElimination,
};

export const knockoutTwoLeggedStrategy: FormatStrategy = {
  code: "KNOCKOUT_TWO_LEGGED",
  label: "Knockout (two legs)",
  shortLabel: "Knockout two legs",
  description: "Home and away legs. Aggregate wins, with away goals or penalties if needed.",
  minTeams: 2,
  maxTeams: 64,
  usesTable: false,
  usesBracket: true,
  usesGroups: false,
  tableMode: "none",
  bracketMode: "two_legged",
  generate: generateTwoLegged,
};

export const groupKoStrategy: FormatStrategy = {
  code: "GROUP_KO",
  label: "Groups then knockout",
  shortLabel: "Group KO",
  description: "Group round-robin, then the top teams advance to a knockout bracket.",
  minTeams: 4,
  maxTeams: 64,
  usesTable: true,
  usesBracket: true,
  usesGroups: true,
  tableMode: "groups",
  bracketMode: "single",
  generate: (teams, config) => generateGroupKo(teams, config, false),
};

export const groupKoTwoLeggedStrategy: FormatStrategy = {
  code: "GROUP_KO_TWO_LEGGED",
  label: "Groups then two-legged knockout",
  shortLabel: "Group KO two legs",
  description: "Group stage, then two-legged knockout rounds decided on aggregate.",
  minTeams: 4,
  maxTeams: 64,
  usesTable: true,
  usesBracket: true,
  usesGroups: true,
  tableMode: "groups",
  bracketMode: "two_legged",
  generate: (teams, config) => generateGroupKo(teams, config, true),
};

export const swissStrategy: FormatStrategy = {
  code: "SWISS",
  label: "Swiss system",
  shortLabel: "Swiss",
  description: "Paired by score each round, no eliminations, a fixed number of rounds.",
  minTeams: 4,
  maxTeams: 64,
  usesTable: true,
  usesBracket: false,
  usesGroups: false,
  tableMode: "single",
  bracketMode: "none",
  generate: generateSwiss,
};

export const multiGroupStrategy: FormatStrategy = {
  code: "MULTI_GROUP_LEAGUE",
  label: "Multiple parallel leagues",
  shortLabel: "Multi-group league",
  description: "Independent groups each run their own league, with an optional overall final.",
  minTeams: 4,
  maxTeams: 64,
  usesTable: true,
  usesBracket: false,
  usesGroups: true,
  tableMode: "groups",
  bracketMode: "none",
  generate: generateMultiGroup,
};

export const customManualStrategy: FormatStrategy = {
  code: "CUSTOM_MANUAL",
  label: "Manual fixtures",
  shortLabel: "Custom manual",
  description: "You create every fixture by hand. The table is still computed from results.",
  minTeams: 2,
  maxTeams: 64,
  usesTable: true,
  usesBracket: false,
  usesGroups: false,
  tableMode: "single",
  bracketMode: "none",
  manual: true,
  generate: () => ({
    fixtures: [],
    warnings: ["Manual format: add fixtures one by one from the fixtures page."],
  }),
};

export const festivalStrategy: FormatStrategy = {
  code: "FESTIVAL",
  label: "Festival (fixtures only)",
  shortLabel: "Festival",
  description: "Fixtures and results without a standings table — friendlies, trials and exhibitions.",
  minTeams: 2,
  maxTeams: 32,
  usesTable: false,
  usesBracket: false,
  usesGroups: false,
  tableMode: "none",
  bracketMode: "none",
  generate: (teams, config) => leagueFixtures(teams, config, false, { stage: "league" }),
};

export { BYE };

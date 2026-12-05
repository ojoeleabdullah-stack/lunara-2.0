import { describe, expect, it } from "vitest";
import {
  computeScorers,
  computeStandings,
  predictionPoints,
  winnerOf,
} from "@/lib/standings";
import { normaliseConfig } from "@/lib/format";

const config = normaliseConfig();

const match = (
  homeTeamId: string,
  awayTeamId: string,
  homeScore: number,
  awayScore: number,
  status = "completed",
) => ({ homeTeamId, awayTeamId, homeScore, awayScore, status });

describe("standings", () => {
  const teams = [
    { id: "a", name: "Alpha" },
    { id: "b", name: "Bravo" },
    { id: "c", name: "Charlie" },
  ];

  it("derives points, goal difference and positions from results", () => {
    const table = computeStandings(teams, [
      match("a", "b", 2, 1),
      match("c", "a", 0, 3),
      match("b", "c", 1, 1),
    ], config);

    expect(table.map((row) => row.teamId)).toEqual(["a", "b", "c"]);
    expect(table[0]).toMatchObject({ played: 2, won: 2, gf: 5, ga: 1, gd: 4, points: 6 });
    expect(table[1]).toMatchObject({ played: 2, drawn: 1, lost: 1, points: 1 });
    expect(table[2]).toMatchObject({ played: 2, drawn: 1, lost: 1, points: 1 });
    expect(table.map((row) => row.position)).toEqual([1, 2, 3]);
  });

  it("does not count scheduled or live matches", () => {
    const table = computeStandings(teams, [
      match("a", "b", 5, 0, "scheduled"),
      match("a", "c", 5, 0, "live"),
    ], config);

    expect(table.every((row) => row.played === 0 && row.points === 0)).toBe(true);
  });

  it("uses goal difference before goals scored by default", () => {
    const table = computeStandings(
      [
        { id: "a", name: "Alpha" },
        { id: "b", name: "Bravo" },
        { id: "c", name: "Charlie" },
        { id: "d", name: "Delta" },
      ],
      [
        match("a", "d", 3, 0),
        match("b", "c", 5, 3),
      ],
      config,
    );

    expect(table[0].teamId).toBe("a");
    expect(table[1].teamId).toBe("b");
  });

  it("supports head-to-head as a tie-breaker", () => {
    const headToHead = normaliseConfig({
      tiebreakers: ["points", "head_to_head", "goal_difference", "name"],
    });

    const table = computeStandings(
      [
        { id: "a", name: "Alpha" },
        { id: "b", name: "Bravo" },
        { id: "c", name: "Charlie" },
        { id: "d", name: "Delta" },
      ],
      [
        // Alpha and Bravo finish level on points. Bravo has the better goal
        // difference, but Alpha won the meeting between them.
        match("a", "b", 1, 0),
        match("b", "d", 5, 0),
      ],
      headToHead,
    );

    expect(table[0].teamId).toBe("a");
    expect(table[1].teamId).toBe("b");
  });
});

describe("scorers", () => {
  it("aggregates goals, assists and cards per player", () => {
    const rows = computeScorers([
      { playerId: "p1", playerName: "Chidi Okafor", teamId: "a", teamName: "Alpha", type: "goal" },
      { playerId: "p1", playerName: "Chidi Okafor", teamId: "a", teamName: "Alpha", type: "goal" },
      { playerId: "p1", playerName: "Chidi Okafor", teamId: "a", teamName: "Alpha", type: "assist" },
      { playerId: "p2", playerName: "Tunde Adeyemi", teamId: "b", teamName: "Bravo", type: "goal" },
      { playerId: "p2", playerName: "Tunde Adeyemi", teamId: "b", teamName: "Bravo", type: "yellow" },
    ]);

    expect(rows[0]).toMatchObject({ playerId: "p1", goals: 2, assists: 1 });
    expect(rows[1]).toMatchObject({ playerId: "p2", goals: 1, yellow: 1 });
  });

  it("ignores untagged events", () => {
    const rows = computeScorers([
      { playerId: null, playerName: null, teamId: "a", teamName: "Alpha", type: "goal" },
    ]);
    expect(rows).toEqual([]);
  });
});

describe("knockout winners", () => {
  const base = {
    homeTeamId: "a",
    awayTeamId: "b",
    penaltyHome: null,
    penaltyAway: null,
    status: "completed",
  };

  it("returns the higher score", () => {
    expect(winnerOf({ ...base, homeScore: 2, awayScore: 1 })).toBe("a");
    expect(winnerOf({ ...base, homeScore: 0, awayScore: 3 })).toBe("b");
  });

  it("uses penalties on a draw", () => {
    expect(
      winnerOf({ ...base, homeScore: 1, awayScore: 1, penaltyHome: 4, penaltyAway: 3 }),
    ).toBe("a");
  });

  it("returns null for an unresolved draw", () => {
    expect(winnerOf({ ...base, homeScore: 1, awayScore: 1 })).toBeNull();
  });

  it("advances the only present team in a bye", () => {
    expect(
      winnerOf({
        ...base,
        awayTeamId: null,
        homeScore: null,
        awayScore: null,
        status: "bye",
      }),
    ).toBe("a");
  });
});

describe("prediction points", () => {
  it("scores exact results, correct outcomes and misses", () => {
    expect(predictionPoints(2, 1, 2, 1)).toBe(3);
    expect(predictionPoints(3, 0, 1, 0)).toBe(1);
    expect(predictionPoints(1, 1, 0, 0)).toBe(1);
    expect(predictionPoints(0, 2, 3, 0)).toBe(0);
  });
});

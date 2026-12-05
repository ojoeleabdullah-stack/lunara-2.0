import { describe, expect, it } from "vitest";
import { FORMAT_LIST, generateFixtures, normaliseConfig, totalRounds } from "@/lib/format";

const teams = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `t${index + 1}`,
    name: `Team ${index + 1}`,
  }));

describe("all 13 PRD formats", () => {
  it("registers every format code exactly once", () => {
    const codes = FORMAT_LIST.map((format) => format.code);
    expect(codes).toHaveLength(13);
    expect(new Set(codes).size).toBe(13);
    expect(codes).toEqual(
      expect.arrayContaining([
        "LEAGUE_SINGLE",
        "LEAGUE_DOUBLE",
        "LEAGUE_SPLIT",
        "LEAGUE_PLAYOFFS",
        "KNOCKOUT_SINGLE",
        "KNOCKOUT_DOUBLE",
        "KNOCKOUT_TWO_LEGGED",
        "GROUP_KO",
        "GROUP_KO_TWO_LEGGED",
        "SWISS",
        "MULTI_GROUP_LEAGUE",
        "CUSTOM_MANUAL",
        "FESTIVAL",
      ]),
    );
  });

  it("generates a double round-robin", () => {
    const result = generateFixtures(
      "LEAGUE_DOUBLE",
      teams(4),
      normaliseConfig({ doubleRound: true }),
    );
    expect(result.fixtures).toHaveLength(12);
  });

  it("generates a split league with championship and relegation groups", () => {
    const result = generateFixtures(
      "LEAGUE_SPLIT",
      teams(8),
      normaliseConfig({ splitPoint: 4 }),
    );
    expect(result.fixtures).toHaveLength(40);
    expect(result.fixtures.some((fixture) => fixture.stage === "split")).toBe(true);
    expect(result.fixtures.some((fixture) => fixture.groupName === "Championship")).toBe(true);
    expect(result.fixtures.some((fixture) => fixture.groupName === "Relegation")).toBe(true);
  });

  it("adds a play-off bracket after the league", () => {
    const result = generateFixtures(
      "LEAGUE_PLAYOFFS",
      teams(8),
      normaliseConfig({ playoffTeams: 4 }),
    );
    expect(result.fixtures).toHaveLength(31);
    expect(result.fixtures.some((fixture) => fixture.stage === "R1")).toBe(true);
  });

  it("generates a double-elimination bracket with loser links", () => {
    const result = generateFixtures("KNOCKOUT_DOUBLE", teams(8), normaliseConfig());
    expect(result.fixtures).toHaveLength(14);
    expect(result.fixtures.some((fixture) => fixture.stage === "lb")).toBe(true);
    expect(result.fixtures.some((fixture) => fixture.stage === "gf")).toBe(true);
    expect(result.fixtures.some((fixture) => fixture.loserMatchNo !== null)).toBe(true);
  });

  it("generates two legs for every knockout tie", () => {
    const result = generateFixtures("KNOCKOUT_TWO_LEGGED", teams(8), normaliseConfig());
    expect(result.fixtures).toHaveLength(14);
    expect(result.fixtures.filter((fixture) => fixture.leg === 1)).toHaveLength(7);
    expect(result.fixtures.filter((fixture) => fixture.leg === 2)).toHaveLength(7);
    for (const stage of ["R1", "R2", "R3"]) {
      const ties = new Set(
        result.fixtures
          .filter((fixture) => fixture.stage === stage)
          .map((fixture) => fixture.tieNo),
      );
      expect(ties.size).toBe({ R1: 4, R2: 2, R3: 1 }[stage]);
    }
  });

  it("generates groups then a knockout bracket", () => {
    const result = generateFixtures(
      "GROUP_KO",
      teams(8),
      normaliseConfig({ groupSize: 4, qualifiersPerGroup: 2 }),
    );
    expect(result.fixtures).toHaveLength(15);
    expect(result.fixtures.filter((fixture) => fixture.stage === "group")).toHaveLength(12);
    expect(result.fixtures.filter((fixture) => fixture.stage === "R1")).toHaveLength(2);
  });

  it("generates groups then a two-legged knockout", () => {
    const result = generateFixtures(
      "GROUP_KO_TWO_LEGGED",
      teams(8),
      normaliseConfig({ groupSize: 4, qualifiersPerGroup: 2 }),
    );
    expect(result.fixtures).toHaveLength(18);
    expect(result.fixtures.filter((fixture) => fixture.stage === "group")).toHaveLength(12);
    expect(result.fixtures.filter((fixture) => fixture.stage === "R1")).toHaveLength(4);
  });

  it("opens Swiss with the first paired round", () => {
    const result = generateFixtures("SWISS", teams(8), normaliseConfig({ swissRounds: 4 }));
    expect(result.fixtures).toHaveLength(4);
    expect(result.fixtures.every((fixture) => fixture.stage === "swiss")).toBe(true);
  });

  it("adds an overall final to a multi-group league", () => {
    const result = generateFixtures(
      "MULTI_GROUP_LEAGUE",
      teams(8),
      normaliseConfig({ groupSize: 4, overallFinal: true }),
    );
    expect(result.fixtures).toHaveLength(13);
    expect(result.fixtures.filter((fixture) => fixture.stage === "final")).toHaveLength(1);
  });

  it("leaves manual fixtures empty for the organiser", () => {
    const result = generateFixtures("CUSTOM_MANUAL", teams(4), normaliseConfig());
    expect(result.fixtures).toHaveLength(0);
  });

  it("generates festival fixtures without a table", () => {
    const result = generateFixtures("FESTIVAL", teams(6), normaliseConfig());
    expect(result.fixtures).toHaveLength(15);
    expect(result.fixtures.every((fixture) => fixture.stage === "league")).toBe(true);
  });

  it("computes a total-round hint for every format", () => {
    for (const format of FORMAT_LIST) {
      const rounds = totalRounds(8, format.code, normaliseConfig());
      expect(Number.isFinite(rounds)).toBe(true);
      expect(rounds).toBeGreaterThan(0);
    }
  });
});

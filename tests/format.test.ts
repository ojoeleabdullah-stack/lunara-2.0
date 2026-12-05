import { describe, expect, it } from "vitest";
import {
  generateFixtures,
  normaliseConfig,
  seedOrder,
  totalRounds,
} from "@/lib/format";

const teams = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `t${index + 1}`,
    name: `Team ${index + 1}`,
  }));

describe("league generation", () => {
  it("creates a complete single round-robin", () => {
    const config = normaliseConfig({ draw: "seeded" });
    const result = generateFixtures("LEAGUE_SINGLE", teams(6), config);

    expect(result.fixtures).toHaveLength(15);
    expect(result.fixtures.every((fixture) => fixture.status === "scheduled")).toBe(true);

    const pairs = new Set(
      result.fixtures.map((fixture) =>
        [fixture.homeTeamId, fixture.awayTeamId].sort().join(":"),
      ),
    );
    expect(pairs.size).toBe(15);
  });

  it("supports an odd team count with a rotating bye", () => {
    const config = normaliseConfig({ draw: "seeded" });
    const result = generateFixtures("LEAGUE_SINGLE", teams(5), config);

    expect(result.fixtures).toHaveLength(10);
    expect(result.warnings.join(" ")).toContain("one team rests");
    expect(totalRounds(5, "LEAGUE_SINGLE")).toBe(5);
  });

  it("doubles the fixture list for a double round-robin", () => {
    const config = normaliseConfig({ draw: "seeded", doubleRound: true });
    const result = generateFixtures("LEAGUE_SINGLE", teams(4), config);

    expect(result.fixtures).toHaveLength(12);
    expect(totalRounds(4, "LEAGUE_SINGLE")).toBe(3);
  });

  it("gives every team one match per matchday", () => {
    const config = normaliseConfig({ draw: "seeded" });
    const result = generateFixtures("LEAGUE_SINGLE", teams(8), config);

    for (let round = 1; round <= 7; round += 1) {
      const roundMatches = result.fixtures.filter((fixture) => fixture.round === round);
      const involved = roundMatches.flatMap((fixture) => [
        fixture.homeTeamId,
        fixture.awayTeamId,
      ]);
      expect(new Set(involved).size).toBe(8);
    }
  });
});

describe("knockout generation", () => {
  it("builds the standard seed order", () => {
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });

  it("creates the right number of matches for a full bracket", () => {
    const result = generateFixtures("KNOCKOUT_SINGLE", teams(8), normaliseConfig());
    expect(result.fixtures).toHaveLength(7);
    expect(result.fixtures.filter((fixture) => fixture.round === 1)).toHaveLength(4);
    expect(result.fixtures.filter((fixture) => fixture.round === 3)).toHaveLength(1);
  });

  it("auto-advances byes into the next round", () => {
    const result = generateFixtures("KNOCKOUT_SINGLE", teams(6), normaliseConfig());
    const byes = result.fixtures.filter((fixture) => fixture.status === "bye");
    expect(byes).toHaveLength(2);

    for (const bye of byes) {
      const next = result.fixtures.find((fixture) => fixture.matchNo === bye.nextMatchNo);
      expect(next).toBeTruthy();
      const advanced = bye.nextSlot === "home" ? next?.homeTeamId : next?.awayTeamId;
      expect(advanced).toBe(bye.homeTeamId ?? bye.awayTeamId);
    }
  });

  it("links every first-round winner into exactly one next slot", () => {
    const result = generateFixtures("KNOCKOUT_SINGLE", teams(16), normaliseConfig());
    const roundOne = result.fixtures.filter((fixture) => fixture.round === 1);
    expect(roundOne).toHaveLength(8);

    const nextSlots = new Set(
      roundOne.map((fixture) => `${fixture.nextMatchNo}:${fixture.nextSlot}`),
    );
    expect(nextSlots.size).toBe(8);
  });
});

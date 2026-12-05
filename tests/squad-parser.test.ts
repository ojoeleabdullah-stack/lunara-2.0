import { describe, expect, it } from "vitest";
import { parseSquad } from "@/lib/squad-parser";

describe("squad paste parser", () => {
  it("parses the common paste shapes", () => {
    const parsed = parseSquad(`
      1. Chidi Okafor | GK
      2. Tunde Adeyemi | DF | 2001-04-12
      3. Emeka Eze - MF
      Musa Ibrahim, FW, 12/03/2004
      Ada Nwosu (c)
    `);

    expect(parsed.players).toHaveLength(5);
    expect(parsed.players[0]).toMatchObject({
      name: "Chidi Okafor",
      jerseyNo: 1,
      position: "GK",
    });
    expect(parsed.players[1]).toMatchObject({
      name: "Tunde Adeyemi",
      jerseyNo: 2,
      position: "DF",
      dob: "2001-04-12",
    });
    expect(parsed.players[2]).toMatchObject({ name: "Emeka Eze", position: "MF" });
    expect(parsed.players[3]).toMatchObject({
      name: "Musa Ibrahim",
      position: "FW",
      dob: "2004-03-12",
    });
    expect(parsed.players[4]).toMatchObject({ name: "Ada Nwosu", captain: true });
  });

  it("ignores header lines, comments and blanks", () => {
    const parsed = parseSquad(`
      Squad list
      # keepers
      1. Chidi Okafor

      2. Tunde Adeyemi
    `);

    expect(parsed.players).toHaveLength(2);
    expect(parsed.players.map((player) => player.name)).toEqual([
      "Chidi Okafor",
      "Tunde Adeyemi",
    ]);
  });

  it("skips duplicate players", () => {
    const parsed = parseSquad(`
      Chidi Okafor
      chidi okafor
      Tunde Adeyemi
    `);

    expect(parsed.players).toHaveLength(2);
    expect(parsed.skipped).toHaveLength(1);
  });

  it("reports lines it cannot understand instead of dropping them silently", () => {
    const parsed = parseSquad(`
      7
      Chidi Okafor
    `);

    expect(parsed.players).toHaveLength(1);
    expect(parsed.skipped).toEqual(["7"]);
  });

  it("reads a trailing shirt number without a separator", () => {
    const parsed = parseSquad("Chidi Okafor 9");
    expect(parsed.players[0]).toMatchObject({ name: "Chidi Okafor", jerseyNo: 9 });
  });
});

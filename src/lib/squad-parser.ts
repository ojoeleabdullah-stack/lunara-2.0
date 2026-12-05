export interface ParsedPlayer {
  name: string;
  jerseyNo: number | null;
  position: string | null;
  dob: string | null;
  captain: boolean;
}

export interface ParsedSquad {
  players: ParsedPlayer[];
  skipped: string[];
}

const POSITIONS: Record<string, string> = {
  gk: "GK",
  "gk.": "GK",
  goalkeeper: "GK",
  keeper: "GK",
  df: "DF",
  def: "DF",
  defender: "DF",
  cb: "DF",
  lb: "DF",
  rb: "DF",
  mf: "MF",
  mid: "MF",
  midfielder: "MF",
  cm: "MF",
  dm: "MF",
  am: "MF",
  fw: "FW",
  fwd: "FW",
  forward: "FW",
  striker: "FW",
  st: "FW",
  winger: "FW",
};

function cleanName(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, "")
    .trim();
}

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split(" ")
    .map((word) =>
      word.length <= 2 && /^[a-z]+$/.test(word)
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(" ");
}

function parseDob(value: string): string | null {
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return value;
  const local = value.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
  if (local) {
    const day = local[1].padStart(2, "0");
    const month = local[2].padStart(2, "0");
    return `${local[3]}-${month}-${day}`;
  }
  return null;
}

/**
 * Parses the shapes organizers actually paste: numbered lists, CSV-ish rows
 * and "Name - POS" lines. Anything it cannot understand is reported back
 * instead of silently dropped.
 */
export function parseSquad(raw: string): ParsedSquad {
  const players: ParsedPlayer[] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();

  const lines = String(raw ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    if (/^#/.test(line)) continue;
    if (/^(squad|players?|team|name)\b/i.test(line) && line.split(/\s+/).length <= 2) {
      continue;
    }

    const leadingNumber = line.match(/^\s*(\d{1,2})\s*[.)\-:]\s+/);
    let working = line
      .replace(/^\s*\d+\s*[.)\-:]\s*/, "")
      .replace(/\s*\((c|captain)\)\s*$/i, "")
      .trim();

    const captain = /\((c|captain)\)\s*$/i.test(line);

    let parts: string[];
    if (working.includes("|")) parts = working.split("|");
    else if (working.includes(",")) parts = working.split(",");
    else if (working.includes(" - ")) parts = working.split(" - ");
    else parts = [working];

    let name = cleanName(parts[0] ?? "");
    if (!name || /^\d+$/.test(name)) {
      skipped.push(line);
      continue;
    }

    let jerseyNo: number | null = leadingNumber ? Number(leadingNumber[1]) : null;
    let position: string | null = null;
    let dob: string | null = null;

    // "Chidi Okafor 9" — a shirt number with no separator at all.
    const trailingInName = name.match(/\s(\d{1,2})$/);
    if (trailingInName && !jerseyNo) {
      jerseyNo = Number(trailingInName[1]);
      name = name.slice(0, -trailingInName[0].length).trim();
    }

    for (const rawPart of parts.slice(1)) {
      const part = rawPart.trim();
      if (!part) continue;
      if (/^\d{1,2}$/.test(part)) {
        const no = Number(part);
        if (no >= 1 && no <= 99) jerseyNo = no;
        continue;
      }
      const positionMatch = POSITIONS[part.toLowerCase()];
      if (positionMatch) {
        position = positionMatch;
        continue;
      }
      const parsedDob = parseDob(part);
      if (parsedDob) {
        dob = parsedDob;
        continue;
      }
      // "John Doe 7" — a trailing shirt number without a separator
      const trailingNumber = part.match(/\b(\d{1,2})$/);
      if (trailingNumber && !jerseyNo) {
        jerseyNo = Number(trailingNumber[1]);
      }
    }

    const key = titleCase(name);
    if (seen.has(key.toLowerCase())) {
      skipped.push(line);
      continue;
    }
    seen.add(key.toLowerCase());

    players.push({
      name: key,
      jerseyNo,
      position,
      dob,
      captain,
    });
  }

  return { players, skipped };
}

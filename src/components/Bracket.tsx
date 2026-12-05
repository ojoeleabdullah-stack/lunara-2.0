import { roundLabel } from "@/lib/format";
import { winnerOf } from "@/lib/standings";
import type { FixtureRow } from "@/lib/types";

function stageOrder(stage: string): number {
  const match = /^R(\d+)$/.exec(stage);
  return match ? Number(match[1]) : 0;
}

function stageHeading(
  stage: string,
  stageMatches: FixtureRow[],
  allBracket: FixtureRow[],
  format: string,
): string {
  if (stage === "gf") return "Grand final";
  if (stage === "wb") return `Winners round ${stageMatches[0]?.round ?? ""}`;
  if (stage === "lb") {
    const wbRounds = Math.max(
      0,
      ...allBracket.filter((fixture) => fixture.stage === "wb").map((fixture) => fixture.round),
    );
    const index = (stageMatches[0]?.round ?? wbRounds + 1) - wbRounds;
    return `Losers round ${index}`;
  }
  const maxStage = Math.max(
    ...allBracket
      .filter((fixture) => /^R\d+$/.test(fixture.stage))
      .map((fixture) => stageOrder(fixture.stage)),
  );
  return roundLabel(stageOrder(stage), maxStage, format, stage);
}

export function Bracket({
  fixtures,
  format = "KNOCKOUT_SINGLE",
}: {
  fixtures: FixtureRow[];
  totalRounds?: number;
  format?: string;
}) {
  const bracket = fixtures.filter(
    (fixture) => fixture.stage === "wb" || fixture.stage === "lb" || fixture.stage === "gf" || /^R\d+$/.test(fixture.stage),
  );
  if (bracket.length === 0) {
    return (
      <p className="px-4 py-8 text-center text-sm text-mute">
        The bracket appears once the draw is generated.
      </p>
    );
  }

  const stages = [...new Set(bracket.map((fixture) => fixture.stage))].sort((a, b) => {
    const order: Record<string, number> = { wb: 0, lb: 1, gf: 2 };
    if (order[a] !== undefined || order[b] !== undefined) {
      return (order[a] ?? 0) - (order[b] ?? 0) || a.localeCompare(b);
    }
    return stageOrder(a) - stageOrder(b);
  });

  return (
    <div className="scrollbar-thin flex gap-4 overflow-x-auto p-4">
      {stages.map((stage) => {
        const matches = bracket
          .filter((fixture) => fixture.stage === stage)
          .sort((a, b) => (a.tie_no ?? a.match_no) - (b.tie_no ?? b.match_no) || (a.leg ?? 0) - (b.leg ?? 0));
        const twoLegged = matches.some((fixture) => fixture.leg !== null);
        const ties = twoLegged
          ? [...new Set(matches.map((fixture) => fixture.tie_no ?? fixture.match_no))]
          : matches.map((fixture) => fixture.match_no);

        return (
          <div key={stage} className="w-64 shrink-0">
            <p className="mb-3 text-[9px] font-bold uppercase tracking-[0.16em] text-mute">
              {stageHeading(stage, matches, bracket, format)}
            </p>
            <div className="space-y-3">
              {ties.map((tie) => {
                if (twoLegged) {
                  const legs = matches.filter((fixture) => (fixture.tie_no ?? fixture.match_no) === tie);
                  return <TwoLeggedTie key={tie} legs={legs} tieNo={tie} />;
                }
                const fixture = matches.find((match) => match.match_no === tie)!;
                return <MatchCard key={fixture.id} fixture={fixture} />;
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MatchCard({ fixture }: { fixture: FixtureRow }) {
  const winner = winnerOf({
    homeTeamId: fixture.home_team_id,
    awayTeamId: fixture.away_team_id,
    homeScore: fixture.home_score,
    awayScore: fixture.away_score,
    penaltyHome: fixture.penalty_home,
    penaltyAway: fixture.penalty_away,
    status: fixture.status,
  });
  const played = fixture.status === "completed" || fixture.status === "awarded";

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-ink/50">
      <div className="flex items-center justify-between border-b border-line/60 px-3 py-1.5">
        <span className="truncate text-[9px] uppercase tracking-[0.12em] text-mute">
          {fixture.group_name ? `Group ${fixture.group_name} · ` : ""}
          Match {fixture.match_no}
        </span>
        {fixture.status === "bye" ? (
          <span className="text-[9px] uppercase tracking-[0.12em] text-mute">Bye</span>
        ) : played ? (
          <span className="text-[9px] uppercase tracking-[0.12em] text-lime">FT</span>
        ) : (
          <span className="text-[9px] uppercase tracking-[0.12em] text-mute/50">TBD</span>
        )}
      </div>
      <div className="divide-y divide-line/40">
        <Row
          name={fixture.home_name ?? fixture.home_label}
          score={fixture.home_score}
          penalty={fixture.penalty_home}
          winner={Boolean(winner && winner === fixture.home_team_id)}
        />
        <Row
          name={fixture.away_name ?? fixture.away_label}
          score={fixture.away_score}
          penalty={fixture.penalty_away}
          winner={Boolean(winner && winner === fixture.away_team_id)}
        />
      </div>
    </div>
  );
}

function TwoLeggedTie({ legs, tieNo }: { legs: FixtureRow[]; tieNo: number }) {
  const first = legs.find((leg) => leg.leg === 1);
  const second = legs.find((leg) => leg.leg === 2);
  const homeName = first?.home_name ?? first?.home_label ?? second?.away_name ?? "TBD";
  const awayName = first?.away_name ?? first?.away_label ?? second?.home_name ?? "TBD";

  const complete =
    first?.home_score !== null &&
    first?.away_score !== null &&
    second?.home_score !== null &&
    second?.away_score !== null;
  const homeAggregate = complete
    ? (first?.home_score ?? 0) + (second?.away_score ?? 0)
    : null;
  const awayAggregate = complete
    ? (first?.away_score ?? 0) + (second?.home_score ?? 0)
    : null;

  let winner: "home" | "away" | null = null;
  if (homeAggregate !== null && awayAggregate !== null) {
    if (homeAggregate > awayAggregate) winner = "home";
    else if (awayAggregate > homeAggregate) winner = "away";
    else if (
      second?.penalty_home !== null &&
      second?.penalty_home !== undefined &&
      second?.penalty_away !== null &&
      second?.penalty_away !== undefined &&
      second.penalty_home !== second.penalty_away
    ) {
      winner = second.penalty_home > second.penalty_away ? "home" : "away";
    }
  }
  const played = first?.status === "completed" && second?.status === "completed";

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-ink/50">
      <div className="flex items-center justify-between border-b border-line/60 px-3 py-1.5">
        <span className="text-[9px] uppercase tracking-[0.12em] text-mute">Tie {tieNo}</span>
        {played ? (
          <span className="text-[9px] uppercase tracking-[0.12em] text-lime">Aggregate</span>
        ) : (
          <span className="text-[9px] uppercase tracking-[0.12em] text-mute/50">Two legs</span>
        )}
      </div>
      <div className="divide-y divide-line/40">
        <Row
          name={homeName}
          score={homeAggregate}
          penalty={null}
          winner={winner === "home"}
        />
        <Row
          name={awayName}
          score={awayAggregate}
          penalty={null}
          winner={winner === "away"}
        />
      </div>
      <div className="border-t border-line/40 px-3 py-1.5 text-[9px] uppercase tracking-[0.1em] text-mute/60">
        Leg 1 {first?.home_score ?? "–"}–{first?.away_score ?? "–"} · Leg 2 {second?.home_score ?? "–"}–{second?.away_score ?? "–"}
        {second?.penalty_home !== null && second?.penalty_home !== undefined
          ? ` · pens ${second.penalty_home}–${second.penalty_away}`
          : ""}
      </div>
    </div>
  );
}

function Row({
  name,
  score,
  penalty,
  winner,
}: {
  name: string | null | undefined;
  score: number | null;
  penalty: number | null;
  winner: boolean;
}) {
  return (
    <div className={`flex items-center justify-between gap-2 px-3 py-2 ${winner ? "bg-lime/5" : ""}`}>
      <span className={`truncate text-xs ${winner ? "font-semibold text-lime" : "text-bone/85"} ${name ? "" : "text-mute/40"}`}>
        {name ?? "TBD"}
      </span>
      <span className="shrink-0 font-mono text-xs text-bone/80">
        {score ?? "–"}
        {penalty !== null ? <span className="text-[9px] text-mute"> ({penalty})</span> : null}
      </span>
    </div>
  );
}

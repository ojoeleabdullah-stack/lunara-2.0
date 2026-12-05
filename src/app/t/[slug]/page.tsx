import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import {
  getEvents,
  getFixtures,
  getLeaderboard,
  getPredictionCount,
  getSquads,
  getTeams,
  getTournamentBySlug,
} from "@/lib/queries";
import { getFormat, roundLabel, totalRounds, normaliseConfig } from "@/lib/format";
import { formatDate, formatKickoff, formatNumber, publicName } from "@/lib/format-utils";
import { computeScorers, computeStandings, winnerOf } from "@/lib/standings";
import { playerView } from "@/lib/public";
import { appUrl } from "@/lib/config";
import { PublicHeader } from "@/components/PublicHeader";
import { StatusBadge } from "@/components/StatusBadge";
import { StandingsTable } from "@/components/StandingsTable";
import { Bracket } from "@/components/Bracket";
import { ShareButton } from "@/components/ShareButton";

export const dynamic = "force-dynamic";

type Params = { slug: string };

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tournament = await getTournamentBySlug(slug);
  if (!tournament) return { title: "Competition not found — LUNARA" };

  const description = [
    tournament.org_name,
    tournament.venue,
    tournament.starts_on ? `from ${formatDate(tournament.starts_on)}` : null,
    "fixtures, results, table and top scorers on LUNARA.",
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    title: `${tournament.name} — LUNARA`,
    description,
    openGraph: {
      title: tournament.name,
      description,
      type: "website",
    },
  };
}

function groupFixtures<
  T extends { round: number; match_no: number; stage: string; group_name: string | null },
>(items: T[]) {
  const map = new Map<
    string,
    { key: string; round: number; stage: string; groupName: string | null; items: T[] }
  >();
  for (const item of items) {
    const key = `${item.stage}|${item.group_name ?? ""}|${item.round}`;
    const group =
      map.get(key) ?? {
        key,
        round: item.round,
        stage: item.stage,
        groupName: item.group_name,
        items: [],
      };
    group.items.push(item);
    map.set(key, group);
  }
  return [...map.values()].sort(
    (a, b) =>
      a.round - b.round ||
      a.stage.localeCompare(b.stage) ||
      (a.groupName ?? "").localeCompare(b.groupName ?? ""),
  );
}

export default async function PublicTournamentPage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { slug } = await params;
  const tournament = await getTournamentBySlug(slug);
  if (!tournament) notFound();

  const user = await getSessionUser();
  const ownerPreview = Boolean(user && user.orgId === tournament.org_id);

  if (tournament.status === "archived") notFound();
  if (tournament.status === "draft" && !ownerPreview) notFound();

  const [teams, fixtures, events, squads, leaderboard, predictionCount] =
    await Promise.all([
      getTeams(tournament.id),
      getFixtures(tournament.id),
      getEvents(tournament.id),
      getSquads(tournament.id),
      tournament.predictions_enabled
        ? getLeaderboard(tournament.id)
        : Promise.resolve([]),
      tournament.predictions_enabled
        ? getPredictionCount(tournament.id)
        : Promise.resolve(0),
    ]);

  const format = getFormat(tournament.format);
  const config = normaliseConfig(tournament.config as never);
  const rounds = totalRounds(teams.length || 2, tournament.format, config);
  const grouped = groupFixtures(fixtures);

  const tableFilter = (fixture: (typeof fixtures)[number]) => {
    if (tournament.format === "LEAGUE_PLAYOFFS") return fixture.stage === "league";
    if (tournament.format === "LEAGUE_SPLIT") return fixture.stage === "league" || fixture.stage === "split";
    if (tournament.format === "SWISS") return fixture.stage === "swiss";
    if (tournament.format === "GROUP_KO" || tournament.format === "GROUP_KO_TWO_LEGGED" || tournament.format === "MULTI_GROUP_LEAGUE") return fixture.stage === "group";
    return true;
  };

  const tableMatches = fixtures.filter(tableFilter);
  const standings = computeStandings(
    teams,
    tableMatches.map((fixture) => ({
      homeTeamId: fixture.home_team_id,
      awayTeamId: fixture.away_team_id,
      homeScore: fixture.home_score,
      awayScore: fixture.away_score,
      status: fixture.status,
    })),
    config,
  );

  const groupNames = [
    ...new Set(
      fixtures
        .filter((fixture) => fixture.stage === "group" && fixture.group_name)
        .map((fixture) => fixture.group_name as string),
    ),
  ].sort();
  const groupTables = groupNames.map((name) => {
    const groupFixtures = fixtures.filter(
      (fixture) => fixture.stage === "group" && fixture.group_name === name,
    );
    const teamIds = new Set(
      groupFixtures.flatMap((fixture) => [fixture.home_team_id, fixture.away_team_id]).filter(Boolean),
    );
    const groupTeams = teams.filter((team) => teamIds.has(team.id));
    return {
      name,
      rows: computeStandings(
        groupTeams,
        groupFixtures.map((fixture) => ({
          homeTeamId: fixture.home_team_id,
          awayTeamId: fixture.away_team_id,
          homeScore: fixture.home_score,
          awayScore: fixture.away_score,
          status: fixture.status,
        })),
        config,
      ),
    };
  });
  const scorers = computeScorers(
    events.map((event) => ({
      playerId: event.player_id,
      playerName: event.player_name,
      teamId: event.team_id,
      teamName: event.team_name,
      type: event.type,
    })),
  ).slice(0, 8);
  const played = fixtures.filter((fixture) =>
    ["completed", "awarded"].includes(fixture.status),
  ).length;

  const bracketFixtures = fixtures.filter(
    (fixture) =>
      fixture.stage === "gf" ||
      fixture.stage === "final" ||
      /^R\d+$/.test(fixture.stage),
  );
  const final = bracketFixtures.at(-1);
  let championTeamId = final
    ? winnerOf({
        homeTeamId: final.home_team_id,
        awayTeamId: final.away_team_id,
        homeScore: final.home_score,
        awayScore: final.away_score,
        penaltyHome: final.penalty_home,
        penaltyAway: final.penalty_away,
        status: final.status,
      })
    : null;

  if (!championTeamId && !format.usesBracket && tournament.status === "completed") {
    championTeamId = standings[0]?.teamId ?? null;
  }
  if (!championTeamId && tournament.format === "MULTI_GROUP_LEAGUE" && !config.overallFinal) {
    championTeamId = groupTables
      .flatMap((group) => (group.rows[0] ? [group.rows[0]] : []))
      .sort(
        (a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name),
      )[0]?.teamId ?? null;
  }
  const champion = championTeamId
    ? teams.find((team) => team.id === championTeamId)
    : undefined;

  const next = fixtures.find(
    (fixture) =>
      fixture.status === "scheduled" &&
      fixture.home_team_id &&
      fixture.away_team_id,
  );

  const baseUrl = appUrl();
  const publicUrl = `${baseUrl}/t/${tournament.slug}`;
  const payUrl = `${baseUrl}/pay/t/${tournament.slug}`;
  const shareText =
    tournament.entry_fee > 0
      ? `${tournament.name} — fixtures, results and table. Entry fee ₦${tournament.entry_fee.toLocaleString("en-NG")} per team. Pay through LUNARA (card, transfer or cash): ${payUrl}`
      : `${tournament.name} — fixtures, results and table`;

  return (
    <div className="min-h-screen">
      <PublicHeader />

      <main>
        {tournament.status === "draft" && (
          <div className="border-b border-amber/30 bg-amber/10">
            <div className="mx-auto w-full max-w-6xl px-4 py-2.5 text-xs text-amber sm:px-6">
              Draft preview — only you can see this page. Publish it in Settings to share.
            </div>
          </div>
        )}

        <section className="relative overflow-hidden border-b border-line">
          <div className="pitch-grid absolute inset-0 opacity-50" />
          <div className="absolute -right-20 top-0 h-72 w-72 rounded-full bg-lime/10 blur-3xl" />

          <div className="relative mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={tournament.status} />
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">
                {format.label}
              </span>
            </div>

            <h1 className="mt-4 max-w-3xl text-balance font-display text-5xl leading-[0.92] tracking-tight text-bone sm:text-6xl lg:text-7xl">
              {tournament.name}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mute">
              <span>{tournament.org_name}</span>
              <span aria-hidden className="text-mute/40">·</span>
              <span>{tournament.venue ?? "Venue TBC"}</span>
              <span aria-hidden className="text-mute/40">·</span>
              <span>
                {tournament.starts_on ? formatDate(tournament.starts_on) : "Dates TBC"}
                {tournament.ends_on ? ` – ${formatDate(tournament.ends_on)}` : ""}
              </span>
            </div>

            {champion && (
              <div className="mt-6 inline-flex items-center gap-3 rounded-2xl border border-lime/30 bg-lime/10 px-4 py-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-lime font-display text-xs text-ink">
                  ★
                </span>
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-lime">
                    Champions
                  </p>
                  <p className="font-display text-xl tracking-wide text-bone">
                    {champion.name}
                  </p>
                </div>
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <ShareButton url={publicUrl} text={shareText} />
              {tournament.entry_fee > 0 && (
                <Link
                  href={`/pay/t/${tournament.slug}`}
                  className="inline-flex items-center gap-2 rounded-full border border-lime/30 bg-lime/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-lime hover:bg-lime/15"
                >
                  Pay entry fee →
                </Link>
              )}
              {next && (
                <Link
                  href={`/t/${tournament.slug}/m/${next.match_no}`}
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-panel px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-bone hover:border-lime/40 hover:text-lime"
                >
                  Next: {next.home_name} v {next.away_name} →
                </Link>
              )}
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Teams", teams.length],
                ["Matches", fixtures.length],
                ["Played", played],
                ["Goals", scorers.reduce((sum, row) => sum + row.goals, 0)],
              ].map(([label, value]) => (
                <div
                  key={String(label)}
                  className="rounded-xl border border-line bg-panel/80 px-3.5 py-3"
                >
                  <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-mute">
                    {label}
                  </p>
                  <p className="mt-1 font-display text-2xl leading-none text-bone">
                    {value}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
          <div className="grid gap-8 lg:grid-cols-[1.35fr_.65fr]">
            <div className="min-w-0 space-y-8">
              {groupTables.length > 0 && (
                <section className="overflow-hidden rounded-2xl border border-line bg-panel">
                  <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5">
                    <div>
                      <h2 className="font-display text-2xl tracking-wide text-bone">
                        {format.usesBracket ? "Group tables" : "Tables"}
                      </h2>
                      <p className="mt-0.5 text-[11px] text-mute">
                        Top {config.qualifiersPerGroup} advance. Computed from results, never stored.
                      </p>
                    </div>
                    {tournament.status === "live" && <StatusBadge status="live">Live</StatusBadge>}
                  </div>
                  <div className="divide-y divide-line/50">
                    {groupTables.map((group) => (
                      <div key={group.name}>
                        <p className="bg-ink/30 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-lime">
                          Group {group.name}
                        </p>
                        <StandingsTable rows={group.rows} />
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {format.tableMode === "single" && (
                <section className="overflow-hidden rounded-2xl border border-line bg-panel">
                  <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5">
                    <div>
                      <h2 className="font-display text-2xl tracking-wide text-bone">Table</h2>
                      <p className="mt-0.5 text-[11px] text-mute">
                        Computed from results, never stored.
                      </p>
                    </div>
                    {tournament.status === "live" && <StatusBadge status="live">Live</StatusBadge>}
                  </div>
                  <StandingsTable rows={standings} />
                </section>
              )}

              {format.usesBracket && (
                <section className="overflow-hidden rounded-2xl border border-line bg-panel">
                  <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5">
                    <div>
                      <h2 className="font-display text-2xl tracking-wide text-bone">
                        {groupTables.length > 0 || format.tableMode === "single" ? "Play-off bracket" : "Bracket"}
                      </h2>
                      <p className="mt-0.5 text-[11px] text-mute">
                        Winners advance automatically. Byes are automatic.
                      </p>
                    </div>
                    {tournament.status === "live" && <StatusBadge status="live">Live</StatusBadge>}
                  </div>
                  <Bracket fixtures={fixtures} format={tournament.format} />
                </section>
              )}

              {!format.usesTable && !format.usesBracket && (
                <section className="rounded-2xl border border-dashed border-line bg-panel px-4 py-6 text-center">
                  <p className="font-display text-2xl tracking-wide text-bone">FIXTURES ONLY.</p>
                  <p className="mt-1 text-sm text-mute">
                    This format records results without a standings table.
                  </p>
                </section>
              )}

              <section className="overflow-hidden rounded-2xl border border-line bg-panel">
                <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5">
                  <h2 className="font-display text-2xl tracking-wide text-bone">
                    Fixtures & results
                  </h2>
                  <span className="text-[10px] uppercase tracking-[0.12em] text-mute">
                    {played}/{fixtures.length} played
                  </span>
                </div>

                {grouped.length === 0 ? (
                  <p className="px-4 py-10 text-center text-sm text-mute">
                    The fixture list has not been released yet. Check back soon.
                  </p>
                ) : (
                  <div className="divide-y divide-line/50">
                    {grouped.map((group) => (
                      <div key={group.key}>
                        <div className="flex items-center justify-between gap-3 bg-ink/30 px-4 py-2">
                          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-lime">
                            {group.groupName ? `Group ${group.groupName} · ` : ""}
                            {roundLabel(
                              group.round,
                              Math.max(rounds, group.round),
                              tournament.format,
                              group.stage,
                            )}
                          </p>
                          <p className="text-[10px] text-mute">{group.items.length} matches</p>
                        </div>

                        <div className="divide-y divide-line/40">
                          {group.items.map((fixture) => {
                            const done = ["completed", "awarded"].includes(fixture.status);
                            const known = Boolean(
                              fixture.home_team_id && fixture.away_team_id,
                            );

                            return (
                              <Link
                                key={fixture.id}
                                href={`/t/${tournament.slug}/m/${fixture.match_no}`}
                                className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-ink/40"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-sm text-bone">
                                    {fixture.home_name ?? fixture.home_label ?? "TBD"}{" "}
                                    <span className="text-mute">v</span>{" "}
                                    {fixture.away_name ?? fixture.away_label ?? "TBD"}
                                  </p>
                                  <p className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-mute">
                                    {fixture.status === "bye"
                                      ? "Bye"
                                      : formatKickoff(fixture.kickoff_at)}
                                    {fixture.venue ? ` · ${fixture.venue}` : ""}
                                  </p>
                                </div>

                                <div className="shrink-0 text-right">
                                  {done ? (
                                    <p className="font-mono text-sm text-bone">
                                      {fixture.home_score}–{fixture.away_score}
                                      {fixture.penalty_home !== null &&
                                      fixture.penalty_away !== null ? (
                                        <span className="ml-1 text-[10px] text-mute">
                                          ({fixture.penalty_home}–{fixture.penalty_away})
                                        </span>
                                      ) : null}
                                    </p>
                                  ) : fixture.status === "live" ? (
                                    <StatusBadge status="live">Live</StatusBadge>
                                  ) : (
                                    <p className="text-[10px] uppercase tracking-[0.1em] text-mute/50">
                                      {known ? "Scheduled" : "TBD"}
                                    </p>
                                  )}
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <div className="min-w-0 space-y-5">
              <section className="overflow-hidden rounded-2xl border border-line bg-panel">
                <div className="border-b border-line/70 px-4 py-3.5">
                  <h2 className="font-display text-2xl tracking-wide text-bone">
                    Top scorers
                  </h2>
                </div>

                {scorers.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-mute">
                    Goals appear here as they are tagged at the pitch.
                  </p>
                ) : (
                  <ol className="divide-y divide-line/50">
                    {scorers.map((scorer, index) => {
                      const view = playerView(scorer.playerId, scorer.playerName, squads);
                      return (
                        <li key={scorer.playerId} className="flex items-center gap-3 px-4 py-2.5">
                          <span className="w-5 shrink-0 font-mono text-[10px] text-mute">
                            {index + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm text-bone">{view.name}</p>
                            <p className="text-[10px] uppercase tracking-[0.1em] text-mute">
                              {scorer.teamName}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full border border-lime/30 bg-lime/10 px-2 py-0.5 font-display text-sm text-lime">
                            {scorer.goals}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>

              {tournament.predictions_enabled && (
                <section className="overflow-hidden rounded-2xl border border-line bg-panel">
                  <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5">
                    <h2 className="font-display text-2xl tracking-wide text-bone">
                      Predictions
                    </h2>
                    <span className="text-[10px] uppercase tracking-[0.12em] text-lime">
                      {formatNumber(predictionCount)} picks
                    </span>
                  </div>

                  {leaderboard.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-mute">
                      No scored predictions yet. Open a match and call the score.
                    </p>
                  ) : (
                    <ol className="divide-y divide-line/50">
                      {leaderboard.slice(0, 8).map((row, index) => (
                        <li key={row.user_id} className="flex items-center gap-3 px-4 py-2.5">
                          <span className="w-5 shrink-0 font-mono text-[10px] text-mute">
                            {index + 1}
                          </span>
                          <p className="min-w-0 flex-1 truncate text-sm text-bone">
                            {publicName(row.name)}
                          </p>
                          <span className="shrink-0 font-display text-sm text-bone">
                            {row.points}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}

                  {next && (
                    <div className="border-t border-line/70 p-4">
                      <Link
                        href={`/t/${tournament.slug}/m/${next.match_no}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-lime/30 bg-lime/10 px-3 py-2.5 text-xs text-lime hover:bg-lime/15"
                      >
                        Predict {next.home_name} v {next.away_name}
                        <span aria-hidden>→</span>
                      </Link>
                    </div>
                  )}
                </section>
              )}

              <section className="rounded-2xl border border-line bg-panel p-4">
                <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-mute">
                  Competition details
                </h3>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-mute">Format</dt>
                    <dd className="text-right text-bone">{format.label}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-mute">Entry fee</dt>
                    <dd className="text-right text-bone">
                      {tournament.entry_fee > 0
                        ? `₦${tournament.entry_fee.toLocaleString("en-NG")}`
                        : "Free"}
                    </dd>
                  </div>
                  {tournament.entry_fee > 0 && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-mute">Payments</dt>
                      <dd className="text-right">
                        <Link href={`/pay/t/${tournament.slug}`} className="text-lime hover:text-bone">
                          Card · transfer · cash via LUNARA
                        </Link>
                      </dd>
                    </div>
                  )}
                  {tournament.sponsor_name && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-mute">Sponsor</dt>
                      <dd className="text-right text-bone">{tournament.sponsor_name}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3">
                    <dt className="text-mute">Organiser</dt>
                    <dd className="text-right text-bone">{tournament.org_name}</dd>
                  </div>
                </dl>
              </section>

              <section className="rounded-2xl border border-line bg-panel p-4">
                <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime">
                  Run your own
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-mute">
                  Fixtures, results and a public page like this one. Set up a competition
                  in a few minutes.
                </p>
                <Link
                  href={user?.orgId ? "/app" : "/login"}
                  className="mt-3 inline-flex w-full items-center justify-center rounded-full bg-lime px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
                >
                  {user?.orgId ? "Open console" : "Create a tournament"}
                </Link>
              </section>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-7 text-xs text-mute sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>Published with LUNARA · One record for grassroots football.</p>
          <p className="text-mute/60">
            Player data handled under the NDPA 2023. Minors stay private by default.
          </p>
        </div>
      </footer>
    </div>
  );
}

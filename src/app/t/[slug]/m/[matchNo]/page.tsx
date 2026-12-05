import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import {
  getEventsForFixture,
  getFixtureByMatchNo,
  getSquads,
  getTournamentBySlug,
} from "@/lib/queries";
import { getFormat, roundLabel, totalRounds } from "@/lib/format";
import { formatKickoff } from "@/lib/format-utils";
import { winnerOf } from "@/lib/standings";
import { playerView } from "@/lib/public";
import { PublicHeader } from "@/components/PublicHeader";
import { StatusBadge } from "@/components/StatusBadge";
import { PredictionWidget } from "@/components/PredictionWidget";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; matchNo: string }>;
}): Promise<Metadata> {
  const { slug, matchNo } = await params;
  const tournament = await getTournamentBySlug(slug);
  if (!tournament) return { title: "Match — LUNARA" };
  const fixture = await getFixtureByMatchNo(tournament.id, Number(matchNo));
  if (!fixture) return { title: "Match — LUNARA" };

  const title = `${fixture.home_name ?? "TBD"} v ${fixture.away_name ?? "TBD"} — ${tournament.name}`;
  const description = [
    roundLabel(fixture.round, totalRounds(2, tournament.format), tournament.format),
    formatKickoff(fixture.kickoff_at),
    fixture.status === "completed" || fixture.status === "awarded"
      ? `Full time ${fixture.home_score}–${fixture.away_score}`
      : "Follow live on LUNARA.",
  ]
    .filter(Boolean)
    .join(" · ");

  return { title, description, openGraph: { title, description, type: "website" } };
}

const EVENT_LABEL: Record<string, string> = {
  goal: "Goal",
  own_goal: "Own goal",
  assist: "Assist",
  yellow: "Yellow card",
  red: "Red card",
};

export default async function PublicMatchPage({
  params,
}: {
  params: Promise<{ slug: string; matchNo: string }>;
}) {
  const { slug, matchNo } = await params;
  const tournament = await getTournamentBySlug(slug);
  if (!tournament) notFound();

  const user = await getSessionUser();
  const ownerPreview = Boolean(user && user.orgId === tournament.org_id);
  if (tournament.status === "archived") notFound();
  if (tournament.status === "draft" && !ownerPreview) notFound();

  const fixture = await getFixtureByMatchNo(tournament.id, Number(matchNo));
  if (!fixture) notFound();

  const [events, squads] = await Promise.all([
    getEventsForFixture(fixture.id),
    getSquads(tournament.id),
  ]);

  const format = getFormat(tournament.format);
  const rounds = totalRounds(2, tournament.format);
  const winner = winnerOf({
    homeTeamId: fixture.home_team_id,
    awayTeamId: fixture.away_team_id,
    homeScore: fixture.home_score,
    awayScore: fixture.away_score,
    penaltyHome: fixture.penalty_home,
    penaltyAway: fixture.penalty_away,
    status: fixture.status,
  });

  const done = ["completed", "awarded"].includes(fixture.status);
  const locked = !fixture.kickoff_at || new Date(fixture.kickoff_at).getTime() <= Date.now();
  const canPredict =
    tournament.predictions_enabled &&
    fixture.status === "scheduled" &&
    !locked &&
    fixture.home_team_id !== null &&
    fixture.away_team_id !== null;

  return (
    <div className="min-h-screen">
      <PublicHeader />

      <main className="mx-auto w-full max-w-4xl px-4 py-7 sm:px-6 sm:py-10">
        <Link
          href={`/t/${tournament.slug}`}
          className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute hover:text-bone"
        >
          ← {tournament.name}
        </Link>

        <section className="relative mt-4 overflow-hidden rounded-3xl border border-line bg-panel">
          <div className="pitch-grid absolute inset-0 opacity-40" />
          <div className="relative border-b border-line/70 px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime">
                  {roundLabel(fixture.round, Math.max(rounds, fixture.round), tournament.format)}
                </span>
                <span className="text-[10px] text-mute/50">·</span>
                <span className="text-[10px] uppercase tracking-[0.12em] text-mute">
                  Match {fixture.match_no}
                </span>
              </div>
              {fixture.status === "bye" ? (
                <StatusBadge status="bye">Bye</StatusBadge>
              ) : (
                <StatusBadge status={fixture.status} />
              )}
            </div>
          </div>

          <div className="relative px-4 py-8 sm:px-6 sm:py-10">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-6">
              <div className="text-center sm:text-left">
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-mute">
                  Home
                </p>
                <p
                  className={`mt-1.5 font-display text-xl leading-tight tracking-wide sm:text-3xl ${
                    winner && winner === fixture.home_team_id ? "text-lime" : "text-bone"
                  }`}
                >
                  {fixture.home_name ?? "TBD"}
                </p>
              </div>

              <div className="text-center">
                {done ? (
                  <>
                    <p className="font-display text-5xl leading-none tracking-wider text-bone sm:text-6xl">
                      {fixture.home_score}
                      <span className="mx-1 text-mute/50">–</span>
                      {fixture.away_score}
                    </p>
                    {fixture.penalty_home !== null && fixture.penalty_away !== null && (
                      <p className="mt-2 text-[10px] uppercase tracking-[0.14em] text-mute">
                        {fixture.penalty_home}–{fixture.penalty_away} on penalties
                      </p>
                    )}
                    <p className="mt-2 text-[9px] uppercase tracking-[0.18em] text-lime">
                      Full time
                    </p>
                  </>
                ) : fixture.status === "live" ? (
                  <>
                    <p className="font-display text-5xl leading-none tracking-wider text-bone sm:text-6xl">
                      {fixture.home_score ?? 0}
                      <span className="mx-1 text-mute/50">–</span>
                      {fixture.away_score ?? 0}
                    </p>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-[9px] uppercase tracking-[0.18em] text-lime">
                      <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-lime" />
                      Live
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-display text-3xl leading-none tracking-wider text-mute/40">
                      VS
                    </p>
                    <p className="mt-2 text-[9px] uppercase tracking-[0.14em] text-mute">
                      {fixture.status === "bye" ? "No match" : "Scheduled"}
                    </p>
                  </>
                )}
              </div>

              <div className="text-center sm:text-right">
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-mute">
                  Away
                </p>
                <p
                  className={`mt-1.5 font-display text-xl leading-tight tracking-wide sm:text-3xl ${
                    winner && winner === fixture.away_team_id ? "text-lime" : "text-bone"
                  }`}
                >
                  {fixture.away_name ?? "TBD"}
                </p>
              </div>
            </div>

            <p className="mt-6 text-center text-xs text-mute">
              {formatKickoff(fixture.kickoff_at)}
              {fixture.venue ? ` · ${fixture.venue}` : ""}
              {format.usesTable ? ` · ${format.label}` : ""}
            </p>
          </div>
        </section>

        <div className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
          <section className="overflow-hidden rounded-2xl border border-line bg-panel">
            <div className="border-b border-line/70 px-4 py-3">
              <h2 className="font-display text-xl tracking-wide text-bone">Match events</h2>
            </div>

            {events.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-mute">
                {done
                  ? "No events were tagged for this match."
                  : "Events appear here as the match is recorded."}
              </p>
            ) : (
              <ul className="divide-y divide-line/50">
                {events.map((event) => {
                  const view = playerView(event.player_id, event.player_name, squads);
                  const isHome = event.team_id === fixture.home_team_id;
                  return (
                    <li
                      key={event.id}
                      className={`flex items-center gap-3 px-4 py-2.5 ${
                        isHome ? "justify-start" : "flex-row-reverse text-right"
                      }`}
                    >
                      <span className="w-9 shrink-0 font-mono text-[10px] text-mute">
                        {event.minute !== null ? `${event.minute}'` : "—"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-bone">{view.name}</p>
                        <p className="text-[10px] uppercase tracking-[0.1em] text-mute">
                          {EVENT_LABEL[event.type] ?? event.type} ·{" "}
                          {isHome ? fixture.home_name : fixture.away_name}
                        </p>
                      </div>
                      <EventDot type={event.type} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className="space-y-5">
            {canPredict && fixture.home_team_id && fixture.away_team_id && (
              <PredictionWidget
                fixtureId={fixture.id}
                home={fixture.home_name ?? "Home"}
                away={fixture.away_name ?? "Away"}
                signedIn={Boolean(user)}
                lockAt={fixture.kickoff_at}
              />
            )}

            {tournament.predictions_enabled && !canPredict && (
              <section className="rounded-2xl border border-line bg-panel p-4">
                <h2 className="font-display text-xl tracking-wide text-bone">
                  Predictions
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-mute">
                  {done || fixture.status === "live"
                    ? "This match is closed for predictions."
                    : locked
                      ? "Predictions locked at kickoff."
                      : "Predictions open once both teams are known."}
                </p>
              </section>
            )}

            <section className="rounded-2xl border border-line bg-panel p-4">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime">
                Competition
              </h3>
              <p className="mt-2 font-display text-xl tracking-wide text-bone">
                {tournament.name}
              </p>
              <p className="mt-1 text-xs text-mute">
                {tournament.org_name}
                {tournament.venue ? ` · ${tournament.venue}` : ""}
              </p>
              <Link
                href={`/t/${tournament.slug}`}
                className="mt-3 inline-flex w-full items-center justify-center rounded-full border border-line px-4 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-mute hover:border-lime/40 hover:text-lime"
              >
                Table, bracket and fixtures →
              </Link>
            </section>

            <p className="px-1 text-[10px] leading-relaxed text-mute/60">
              Scorers are tagged pitch-side. Minors are shown by initials unless a guardian
              has opted in. Records are attributed and timestamped.
            </p>
          </div>
        </div>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-2 px-4 py-7 text-xs text-mute sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>LUNARA · One record for grassroots football.</p>
          <Link href={`/t/${tournament.slug}`} className="hover:text-bone">
            All fixtures →
          </Link>
        </div>
      </footer>
    </div>
  );
}

function EventDot({ type }: { type: string }) {
  const color =
    type === "goal" ? "bg-lime" : type === "red" ? "bg-red" : type === "yellow" ? "bg-amber" : "bg-mute";
  return <span className={`h-2 w-2 shrink-0 rounded-full ${color}`} />;
}

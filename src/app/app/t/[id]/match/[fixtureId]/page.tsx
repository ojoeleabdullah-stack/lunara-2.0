import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrganizer } from "@/lib/auth";
import { getEventsForFixture, getFixtureById, getSquads, getTournamentForOrg } from "@/lib/queries";
import { formatKickoff } from "@/lib/format-utils";
import { roundLabel, totalRounds } from "@/lib/format";
import { ManageHeader } from "@/components/ManageHeader";
import { MatchConsole } from "@/components/MatchConsole";

export const dynamic = "force-dynamic";

export default async function MatchPage({
  params,
}: {
  params: Promise<{ id: string; fixtureId: string }>;
}) {
  const user = await requireOrganizer();
  const { id, fixtureId } = await params;
  const tournament = await getTournamentForOrg(id, user.orgId);
  if (!tournament) notFound();

  const fixture = await getFixtureById(fixtureId);
  if (!fixture || fixture.tournament_id !== id) notFound();

  const [squads, events] = await Promise.all([
    getSquads(id),
    getEventsForFixture(fixtureId),
  ]);

  const homeSquad = squads
    .filter((registration) => registration.team_id === fixture.home_team_id)
    .map((registration) => ({
      id: registration.player_id,
      name: registration.full_name,
      jerseyNo: registration.jersey_no,
      position: registration.position,
    }))
    .sort((a, b) => (a.jerseyNo ?? 99) - (b.jerseyNo ?? 99));

  const awaySquad = squads
    .filter((registration) => registration.team_id === fixture.away_team_id)
    .map((registration) => ({
      id: registration.player_id,
      name: registration.full_name,
      jerseyNo: registration.jersey_no,
      position: registration.position,
    }))
    .sort((a, b) => (a.jerseyNo ?? 99) - (b.jerseyNo ?? 99));

  const ready = Boolean(fixture.home_team_id && fixture.away_team_id);
  const isKnockout = tournament.format === "KNOCKOUT_SINGLE";

  return (
    <div>
      <ManageHeader tournament={tournament} active="fixtures" />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/app/t/${id}/fixtures`}
            className="text-[10px] font-bold uppercase tracking-[0.14em] text-mute hover:text-bone"
          >
            ← Fixture list
          </Link>
          <p className="mt-2 text-[10px] uppercase tracking-[0.14em] text-lime">
            {roundLabel(
              fixture.round,
              Math.max(totalRounds(2, tournament.format), fixture.round),
              tournament.format,
            )}{" "}
            · Match {fixture.match_no}
          </p>
          <p className="text-xs text-mute">
            {formatKickoff(fixture.kickoff_at)}
            {fixture.venue ? ` · ${fixture.venue}` : ""}
          </p>
        </div>
        <Link
          href={`/t/${tournament.slug}/m/${fixture.match_no}`}
          className="rounded-full border border-line bg-panel px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-mute hover:border-lime/40 hover:text-lime"
        >
          View public match page ↗
        </Link>
      </div>

      <div className="mt-5">
        {fixture.status === "bye" ? (
          <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
            <p className="font-display text-3xl tracking-wide text-bone">THIS IS A BYE.</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-mute">
              The team advanced automatically. There is no match to record.
            </p>
          </div>
        ) : !ready ? (
          <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
            <p className="font-display text-3xl tracking-wide text-bone">TEAMS NOT DECIDED.</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-mute">
              This match will become playable when the feeder results are recorded.
            </p>
          </div>
        ) : (
          <MatchConsole
            fixture={{
              id: fixture.id,
              status: fixture.status,
              homeScore: fixture.home_score,
              awayScore: fixture.away_score,
              penaltyHome: fixture.penalty_home,
              penaltyAway: fixture.penalty_away,
            }}
            home={{ id: fixture.home_team_id!, name: fixture.home_name ?? "Home" }}
            away={{ id: fixture.away_team_id!, name: fixture.away_name ?? "Away" }}
            homeSquad={homeSquad}
            awaySquad={awaySquad}
            initialEvents={events.map((event) => ({
              key: event.id,
              teamId: event.team_id,
              playerId: event.player_id,
              playerName: event.player_name,
              type: event.type,
              minute: event.minute,
            }))}
            isKnockout={isKnockout}
          />
        )}
      </div>
    </div>
  );
}

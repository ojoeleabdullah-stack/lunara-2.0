import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrganizer } from "@/lib/auth";
import {
  addManualFixtureAction,
  deleteManualFixtureAction,
  generateFixturesAction,
  rescheduleFixtureAction,
} from "@/lib/actions";
import { getFixtures, getTeams, getTournamentForOrg } from "@/lib/queries";
import {
  dateInputValue,
  formatKickoff,
  timeInputValue,
  statusLabel,
} from "@/lib/format-utils";
import { getFormat, normaliseConfig, roundLabel, totalRounds } from "@/lib/format";
import { Flash } from "@/components/Flash";
import { ManageHeader } from "@/components/ManageHeader";
import { StatusBadge } from "@/components/StatusBadge";
import type { FixtureRow, TeamRow } from "@/lib/types";

export const dynamic = "force-dynamic";

interface FixtureGroup {
  key: string;
  round: number;
  stage: string;
  groupName: string | null;
  items: FixtureRow[];
}

function groupFixtures(fixtures: FixtureRow[]): FixtureGroup[] {
  const map = new Map<string, FixtureGroup>();
  for (const fixture of fixtures) {
    const key = `${fixture.stage}|${fixture.group_name ?? ""}|${fixture.round}`;
    const group =
      map.get(key) ?? {
        key,
        round: fixture.round,
        stage: fixture.stage,
        groupName: fixture.group_name,
        items: [],
      };
    group.items.push(fixture);
    map.set(key, group);
  }
  return [...map.values()].sort(
    (a, b) =>
      a.round - b.round ||
      a.stage.localeCompare(b.stage) ||
      (a.groupName ?? "").localeCompare(b.groupName ?? ""),
  );
}

function ManualFixtureForm({
  tournamentId,
  teams,
}: {
  tournamentId: string;
  teams: TeamRow[];
}) {
  return (
    <form
      action={addManualFixtureAction}
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
    >
      <input type="hidden" name="tournamentId" value={tournamentId} />
      <div className="lg:col-span-2">
        <label className="mb-1 block text-[9px] uppercase tracking-[0.1em] text-mute">
          Home team
        </label>
        <select
          name="homeTeamId"
          required
          className="w-full rounded-lg border border-line bg-ink px-2.5 py-2 text-xs text-bone focus:border-lime"
        >
          <option value="">Choose…</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
      </div>
      <div className="lg:col-span-2">
        <label className="mb-1 block text-[9px] uppercase tracking-[0.1em] text-mute">
          Away team
        </label>
        <select
          name="awayTeamId"
          required
          className="w-full rounded-lg border border-line bg-ink px-2.5 py-2 text-xs text-bone focus:border-lime"
        >
          <option value="">Choose…</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-[9px] uppercase tracking-[0.1em] text-mute">
          Round
        </label>
        <input
          name="round"
          type="number"
          min={1}
          defaultValue={1}
          className="w-full rounded-lg border border-line bg-ink px-2.5 py-2 text-xs text-bone focus:border-lime"
        />
      </div>
      <div>
        <label className="mb-1 block text-[9px] uppercase tracking-[0.1em] text-mute">
          Date
        </label>
        <input
          name="date"
          type="date"
          required
          className="w-full rounded-lg border border-line bg-ink px-2.5 py-2 text-xs text-bone focus:border-lime"
        />
      </div>
      <div>
        <label className="mb-1 block text-[9px] uppercase tracking-[0.1em] text-mute">
          Time
        </label>
        <input
          name="time"
          type="time"
          defaultValue="16:00"
          className="w-full rounded-lg border border-line bg-ink px-2.5 py-2 text-xs text-bone focus:border-lime"
        />
      </div>
      <div className="lg:col-span-2">
        <label className="mb-1 block text-[9px] uppercase tracking-[0.1em] text-mute">
          Venue
        </label>
        <input
          name="venue"
          placeholder="Pitch"
          className="w-full rounded-lg border border-line bg-ink px-2.5 py-2 text-xs text-bone focus:border-lime"
        />
      </div>
      <div className="flex items-end lg:col-span-2">
        <button
          type="submit"
          className="w-full rounded-full bg-lime px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink hover:bg-lime-dim"
        >
          Add fixture
        </button>
      </div>
    </form>
  );
}

function FixtureList({
  tournamentId,
  format,
  rounds,
  grouped,
  played,
  manual = false,
}: {
  tournamentId: string;
  format: string;
  rounds: number;
  grouped: FixtureGroup[];
  played: number;
  manual?: boolean;
}) {
  const total = grouped.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-panel p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-bone">
            {total} fixtures · {played} played
          </p>
          <p className="text-xs text-mute">
            {manual ? "Manual fixtures" : format} · {grouped.length} blocks
          </p>
        </div>
        {manual ? (
          <p className="text-[11px] text-mute/60">
            Add more matches above. Delete an unplayed fixture from its row.
          </p>
        ) : played === 0 ? (
          <form action={generateFixturesAction}>
            <input type="hidden" name="tournamentId" value={tournamentId} />
            <button
              type="submit"
              className="rounded-full border border-line px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-mute hover:border-amber/40 hover:text-amber"
            >
              Regenerate fixtures
            </button>
          </form>
        ) : (
          <p className="text-[11px] text-mute/60">
            Results exist, so the fixture list is locked.
          </p>
        )}
      </div>

      {grouped.map((group) => (
        <section
          key={group.key}
          className="overflow-hidden rounded-2xl border border-line bg-panel"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3">
            <h2 className="font-display text-xl tracking-wide text-bone">
              {group.groupName ? `Group ${group.groupName} · ` : ""}
              {roundLabel(group.round, Math.max(rounds, group.round), format, group.stage)}
            </h2>
            <span className="text-[10px] uppercase tracking-[0.12em] text-mute">
              {group.items.length} match{group.items.length === 1 ? "" : "es"}
            </span>
          </div>

          <div className="divide-y divide-line/60">
            {group.items.map((fixture) => {
              const ready = Boolean(fixture.home_team_id && fixture.away_team_id);
              const canEnter = ready && fixture.status !== "bye";
              const score =
                fixture.home_score !== null && fixture.away_score !== null
                  ? `${fixture.home_score}–${fixture.away_score}`
                  : null;

              return (
                <div key={fixture.id} className="px-4 py-3.5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-8 shrink-0 font-mono text-[10px] text-mute/60">
                        {String(fixture.match_no).padStart(2, "0")}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-bone">
                          {fixture.home_name ?? fixture.home_label ?? "TBD"}{" "}
                          <span className="font-normal text-mute">v</span>{" "}
                          {fixture.away_name ?? fixture.away_label ?? "TBD"}
                        </p>
                        <p className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-mute">
                          {formatKickoff(fixture.kickoff_at)}
                          {fixture.venue ? ` · ${fixture.venue}` : ""}
                          {fixture.leg ? ` · Leg ${fixture.leg}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      {fixture.status === "bye" ? (
                        <StatusBadge status="bye">Bye</StatusBadge>
                      ) : score ? (
                        <span className="rounded-full border border-line bg-ink px-3 py-1 font-mono text-sm text-bone">
                          {score}
                          {fixture.penalty_home !== null && fixture.penalty_away !== null
                            ? ` (${fixture.penalty_home}–${fixture.penalty_away} pens)`
                            : ""}
                        </span>
                      ) : (
                        <StatusBadge status={fixture.status} />
                      )}

                      {canEnter && (
                        <Link
                          href={`/app/t/${tournamentId}/match/${fixture.id}`}
                          className="rounded-full bg-bone px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink hover:bg-lime"
                        >
                          {fixture.status === "completed" ? "Edit result" : "Enter result"}
                        </Link>
                      )}

                      {manual && !["completed", "awarded"].includes(fixture.status) && (
                        <form action={deleteManualFixtureAction}>
                          <input type="hidden" name="tournamentId" value={tournamentId} />
                          <input type="hidden" name="fixtureId" value={fixture.id} />
                          <button
                            type="submit"
                            className="rounded-full border border-line px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-mute hover:border-red/40 hover:text-red"
                          >
                            Delete
                          </button>
                        </form>
                      )}
                    </div>
                  </div>

                  {canEnter && fixture.status !== "completed" && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-[10px] font-bold uppercase tracking-[0.12em] text-mute/60 hover:text-mute">
                        Reschedule
                      </summary>
                      <form
                        action={rescheduleFixtureAction}
                        className="mt-2 flex flex-wrap items-end gap-2"
                      >
                        <input type="hidden" name="tournamentId" value={tournamentId} />
                        <input type="hidden" name="fixtureId" value={fixture.id} />
                        <div>
                          <label className="mb-1 block text-[9px] uppercase tracking-[0.1em] text-mute">
                            Date
                          </label>
                          <input
                            name="date"
                            type="date"
                            defaultValue={dateInputValue(fixture.kickoff_at)}
                            required
                            className="rounded-lg border border-line bg-ink px-2.5 py-1.5 text-xs text-bone focus:border-lime"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[9px] uppercase tracking-[0.1em] text-mute">
                            Time
                          </label>
                          <input
                            name="time"
                            type="time"
                            defaultValue={timeInputValue(fixture.kickoff_at)}
                            className="rounded-lg border border-line bg-ink px-2.5 py-1.5 text-xs text-bone focus:border-lime"
                          />
                        </div>
                        <div className="min-w-[140px] flex-1">
                          <label className="mb-1 block text-[9px] uppercase tracking-[0.1em] text-mute">
                            Venue
                          </label>
                          <input
                            name="venue"
                            defaultValue={fixture.venue ?? ""}
                            className="w-full rounded-lg border border-line bg-ink px-2.5 py-1.5 text-xs text-bone focus:border-lime"
                          />
                        </div>
                        <button
                          type="submit"
                          className="rounded-full border border-line px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-mute hover:border-lime/40 hover:text-lime"
                        >
                          Save
                        </button>
                      </form>
                    </details>
                  )}

                  {fixture.status === "completed" && fixture.awarded_reason && (
                    <p className="mt-2 text-[10px] uppercase tracking-[0.1em] text-amber">
                      {statusLabel(fixture.status)} · {fixture.awarded_reason}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

export default async function FixturesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const user = await requireOrganizer();
  const { id } = await params;
  const tournament = await getTournamentForOrg(id, user.orgId);
  if (!tournament) notFound();

  const [teams, fixtures, messages] = await Promise.all([
    getTeams(id),
    getFixtures(id),
    searchParams,
  ]);

  const format = getFormat(tournament.format);
  const config = normaliseConfig(tournament.config as never);
  const rounds = totalRounds(teams.length || 2, tournament.format, config);
  const played = fixtures.filter((f) => ["completed", "awarded", "live"].includes(f.status)).length;
  const grouped = groupFixtures(fixtures);

  return (
    <div>
      <ManageHeader tournament={tournament} active="fixtures" />
      <div className="mt-6">
        <Flash ok={messages.ok} error={messages.error} />
      </div>

      {teams.length < 2 ? (
        <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
          <p className="font-display text-3xl tracking-wide text-bone">TEAMS FIRST.</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-mute">
            A fixture list needs at least two teams. Add them, then come back.
          </p>
          <Link
            href={`/app/t/${id}/teams`}
            className="mt-5 inline-flex rounded-full bg-lime px-5 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
          >
            Add teams →
          </Link>
        </div>
      ) : format.manual ? (
        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-panel p-6 sm:p-8">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lime">
              Manual fixtures
            </p>
            <h2 className="mt-2 font-display text-3xl tracking-wide text-bone">
              BUILD THE LIST YOURSELF.
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-mute">
              {format.description} Add each match below. The table is still computed from
              the results you record.
            </p>
            <div className="mt-5">
              <ManualFixtureForm tournamentId={id} teams={teams} />
            </div>
          </section>

          {fixtures.length > 0 && (
            <FixtureList
              tournamentId={id}
              format={tournament.format}
              rounds={rounds}
              grouped={grouped}
              played={played}
              manual
            />
          )}
        </div>
      ) : fixtures.length === 0 ? (
        <section className="rounded-2xl border border-line bg-panel p-6 sm:p-8">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lime">Fixture generator</p>
          <h2 className="mt-2 font-display text-3xl tracking-wide text-bone">
            {teams.length} TEAMS. ONE TAP.
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-mute">
            {format.label} · {format.description}. Kickoff dates are assigned from
            the start date at the interval you chose. You can reschedule any match
            before it is played.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <form action={generateFixturesAction}>
              <input type="hidden" name="tournamentId" value={id} />
              <button
                type="submit"
                className="rounded-full bg-lime px-6 py-3 text-xs font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
              >
                Generate fixtures
              </button>
            </form>
            <span className="text-xs text-mute">
              {format.bracketMode === "single" || format.bracketMode === "double" || format.bracketMode === "two_legged"
                ? "Knockout bracket with automatic byes"
                : `${format.label} schedule`}
            </span>
          </div>
        </section>
      ) : (
        <FixtureList
          tournamentId={id}
          format={tournament.format}
          rounds={rounds}
          grouped={grouped}
          played={played}
        />
      )}
    </div>
  );
}

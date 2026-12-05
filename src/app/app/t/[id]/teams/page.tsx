import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrganizer } from "@/lib/auth";
import {
  addTeamsAction,
  pasteSquadAction,
  removeRegistrationAction,
  removeTeamAction,
  updateTeamAction,
} from "@/lib/actions";
import { getSquads, getTeams, getTournamentForOrg } from "@/lib/queries";
import { isMinor } from "@/lib/format-utils";
import { Flash } from "@/components/Flash";
import { ManageHeader } from "@/components/ManageHeader";
import type { RegistrationRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function TeamsPage({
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

  const [teams, squads, messages] = await Promise.all([
    getTeams(id),
    getSquads(id),
    searchParams,
  ]);

  const byTeam = new Map<string, RegistrationRow[]>();
  for (const registration of squads) {
    const list = byTeam.get(registration.team_id) ?? [];
    list.push(registration);
    byTeam.set(registration.team_id, list);
  }

  const totalPlayers = squads.length;

  return (
    <div>
      <ManageHeader tournament={tournament} active="teams" />
      <div className="mt-6">
        <Flash ok={messages.ok} error={messages.error} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div>
          <section className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl tracking-wide text-bone">Teams</h2>
                <p className="mt-1 text-sm text-mute">
                  {teams.length} team{teams.length === 1 ? "" : "s"} · {totalPlayers} player
                  {totalPlayers === 1 ? "" : "s"} registered
                </p>
              </div>
            </div>

            <form action={addTeamsAction} className="mt-4">
              <input type="hidden" name="tournamentId" value={id} />
              <label htmlFor="teams" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.16em] text-mute">
                Add teams — one per line
              </label>
              <textarea
                id="teams"
                name="teams"
                rows={3}
                placeholder={"Yaba Rovers\nAkoka United\nSurulere Stars\nBariga FC"}
                className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-sm text-bone outline-none placeholder:text-mute/40 focus:border-lime"
              />
              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="text-xs text-mute">You can paste a whole list at once.</p>
                <button
                  type="submit"
                  className="rounded-full bg-lime px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
                >
                  Add teams
                </button>
              </div>
            </form>
          </section>

          <div className="mt-4 space-y-3">
            {teams.length === 0 && (
              <div className="rounded-2xl border border-dashed border-line px-5 py-10 text-center">
                <p className="font-display text-2xl tracking-wide text-bone">NO TEAMS YET.</p>
                <p className="mt-2 text-sm text-mute">
                  Paste the team names above. Squads come next.
                </p>
              </div>
            )}

            {teams.map((team) => {
              const squad = byTeam.get(team.id) ?? [];
              const minors = squad.filter((player) => isMinor(player.dob)).length;

              return (
                <article key={team.id} className="overflow-hidden rounded-2xl border border-line bg-panel">
                  <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-lime/30 bg-lime/10 font-display text-xs text-lime">
                        {team.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold text-bone">{team.name}</h3>
                        <p className="text-[10px] uppercase tracking-[0.12em] text-mute">
                          {squad.length} player{squad.length === 1 ? "" : "s"}
                          {minors > 0 ? ` · ${minors} minor${minors === 1 ? "" : "s"}` : ""}
                        </p>
                      </div>
                    </div>

                    <form action={removeTeamAction}>
                      <input type="hidden" name="tournamentId" value={id} />
                      <input type="hidden" name="teamId" value={team.id} />
                      <button
                        type="submit"
                        className="text-[10px] font-bold uppercase tracking-[0.12em] text-mute/60 hover:text-red"
                      >
                        Remove
                      </button>
                    </form>
                  </div>

                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[10px] font-bold uppercase tracking-[0.14em] text-mute hover:text-bone">
                      <span>{squad.length > 0 ? "View squad & add players" : "Paste squad"}</span>
                      <span className="text-lime transition group-open:rotate-45">+</span>
                    </summary>

                    <div className="border-t border-line/70 px-4 py-4">
                      <form
                        action={updateTeamAction}
                        className="mb-5 flex flex-wrap items-end gap-2 rounded-xl border border-line/60 bg-ink/30 p-3"
                      >
                        <input type="hidden" name="tournamentId" value={id} />
                        <input type="hidden" name="teamId" value={team.id} />
                        <div className="min-w-[160px] flex-1">
                          <label className="mb-1 block text-[9px] uppercase tracking-[0.1em] text-mute">
                            Team name
                          </label>
                          <input
                            name="name"
                            defaultValue={team.name}
                            maxLength={60}
                            className="w-full rounded-lg border border-line bg-ink px-2.5 py-1.5 text-xs text-bone focus:border-lime"
                          />
                        </div>
                        <div className="w-24">
                          <label className="mb-1 block text-[9px] uppercase tracking-[0.1em] text-mute">
                            Short
                          </label>
                          <input
                            name="shortName"
                            defaultValue={team.short_name ?? ""}
                            maxLength={8}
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

                      {squad.length > 0 && (
                        <div className="mb-5 overflow-x-auto">
                          <table className="w-full text-left text-sm">
                            <thead>
                              <tr className="text-[9px] uppercase tracking-[0.14em] text-mute">
                                <th className="pb-2 pr-2 font-semibold">#</th>
                                <th className="pb-2 pr-2 font-semibold">Player</th>
                                <th className="pb-2 pr-2 font-semibold">Pos</th>
                                <th className="pb-2 pr-2 font-semibold">Visibility</th>
                                <th className="pb-2 text-right font-semibold">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-line/60">
                              {squad.map((player) => (
                                <tr key={player.id} className="text-bone/90">
                                  <td className="py-2 pr-2 font-mono text-xs text-mute">
                                    {player.jersey_no ?? "—"}
                                  </td>
                                  <td className="py-2 pr-2">
                                    <span className="font-medium">{player.full_name}</span>
                                    {player.is_captain && (
                                      <span className="ml-2 rounded border border-amber/30 px-1 py-0.5 text-[8px] uppercase tracking-[0.1em] text-amber">
                                        C
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 pr-2 text-xs text-mute">{player.position ?? "—"}</td>
                                  <td className="py-2 pr-2 text-[10px] uppercase tracking-[0.1em]">
                                    {isMinor(player.dob) ? (
                                      <span className="rounded border border-amber/30 bg-amber/10 px-1.5 py-0.5 text-amber">
                                        Minor · private
                                      </span>
                                    ) : (
                                      <span className="text-mute/60">Private</span>
                                    )}
                                  </td>
                                  <td className="py-2 text-right">
                                    <form action={removeRegistrationAction}>
                                      <input type="hidden" name="tournamentId" value={id} />
                                      <input
                                        type="hidden"
                                        name="registrationId"
                                        value={player.id}
                                      />
                                      <button
                                        type="submit"
                                        className="text-[10px] font-bold uppercase tracking-[0.1em] text-mute/60 hover:text-red"
                                      >
                                        Remove
                                      </button>
                                    </form>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      <form action={pasteSquadAction}>
                        <input type="hidden" name="tournamentId" value={id} />
                        <input type="hidden" name="teamId" value={team.id} />
                        <label
                          htmlFor={`squad-${team.id}`}
                          className="mb-2 block text-[10px] font-bold uppercase tracking-[0.16em] text-mute"
                        >
                          Paste {team.name} squad
                        </label>
                        <textarea
                          id={`squad-${team.id}`}
                          name="squad"
                          rows={5}
                          placeholder={"1. Chidi Okafor | GK\n2. Tunde Adeyemi | DF | 2001-04-12\n3. Emeka Eze - MF\nMusa Ibrahim, FW"}
                          className="w-full rounded-xl border border-line bg-ink px-3.5 py-3 font-mono text-xs leading-relaxed text-bone outline-none placeholder:text-mute/40 focus:border-lime"
                        />
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                          <p className="max-w-md text-[11px] leading-relaxed text-mute">
                            One player per line. Number, name, position and date of birth are
                            all optional after the name. Minors stay private until a guardian
                            opts in.
                          </p>
                          <button
                            type="submit"
                            className="rounded-full bg-bone px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime"
                          >
                            Add squad
                          </button>
                        </div>
                      </form>
                    </div>
                  </details>
                </article>
              );
            })}
          </div>
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-line bg-panel p-5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime">Next step</h3>
            <p className="mt-2 text-sm leading-relaxed text-mute">
              Once the teams are in, generate the fixture list. You can regenerate it as
              long as no result has been recorded.
            </p>
            <Link
              href={`/app/t/${id}/fixtures`}
              className="mt-4 inline-flex w-full items-center justify-center rounded-full bg-lime px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
            >
              Go to fixtures →
            </Link>
          </section>

          <section className="rounded-2xl border border-line bg-panel p-5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-mute">Paste formats</h3>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-mute">
              <li><span className="font-mono text-bone/80">Chidi Okafor</span> — name only</li>
              <li><span className="font-mono text-bone/80">1. Chidi Okafor | GK</span> — number, position</li>
              <li><span className="font-mono text-bone/80">Chidi Okafor, DF, 2001-04-12</span> — with DOB</li>
              <li><span className="font-mono text-bone/80">Chidi Okafor (c)</span> — captain</li>
            </ul>
            <p className="mt-3 text-[11px] leading-relaxed text-mute/60">
              A 20-player squad should take under two minutes. Duplicate lines are skipped.
            </p>
          </section>

          <section className="rounded-2xl border border-amber/20 bg-amber/5 p-5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber">Privacy default</h3>
            <p className="mt-2 text-xs leading-relaxed text-mute">
              Player profiles are private. A minor is never publicly visible without a
              recorded guardian opt-in. Public match pages show scoring names; minors are
              shown by initials until consent is recorded.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

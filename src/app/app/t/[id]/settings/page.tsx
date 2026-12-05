import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrganizer } from "@/lib/auth";
import {
  deleteTournamentAction,
  setTournamentStatusAction,
  updateTournamentAction,
} from "@/lib/actions";
import { appUrl } from "@/lib/config";
import { getTournamentForOrg } from "@/lib/queries";
import { dateInputValue, formatDate, formatNaira } from "@/lib/format-utils";
import { getFormat, normaliseConfig } from "@/lib/format";
import { Flash } from "@/components/Flash";
import { ManageHeader } from "@/components/ManageHeader";
import { ShareButton } from "@/components/ShareButton";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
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

  const messages = await searchParams;
  const config = normaliseConfig(tournament.config as Record<string, unknown>);
  const format = getFormat(tournament.format);
  const baseUrl = appUrl();
  const publicUrl = `${baseUrl}/t/${tournament.slug}`;

  return (
    <div>
      <ManageHeader tournament={tournament} active="settings" />
      <div className="mt-6">
        <Flash ok={messages.ok} error={messages.error} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <form action={updateTournamentAction} className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
            <input type="hidden" name="tournamentId" value={id} />
            <h2 className="font-display text-2xl tracking-wide text-bone">Tournament details</h2>

            <div className="mt-5 grid gap-4">
              <div>
                <label htmlFor="name" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                  Name
                </label>
                <input
                  id="name"
                  name="name"
                  defaultValue={tournament.name}
                  required
                  maxLength={90}
                  className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="startsOn" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                    Starts
                  </label>
                  <input
                    id="startsOn"
                    name="startsOn"
                    type="date"
                    defaultValue={dateInputValue(tournament.starts_on)}
                    className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
                  />
                </div>
                <div>
                  <label htmlFor="endsOn" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                    Ends
                  </label>
                  <input
                    id="endsOn"
                    name="endsOn"
                    type="date"
                    defaultValue={dateInputValue(tournament.ends_on)}
                    className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="venue" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                    Venue
                  </label>
                  <input
                    id="venue"
                    name="venue"
                    defaultValue={tournament.venue ?? ""}
                    className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
                  />
                </div>
                <div>
                  <label htmlFor="entryFee" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                    Entry fee (₦)
                  </label>
                  <input
                    id="entryFee"
                    name="entryFee"
                    inputMode="numeric"
                    defaultValue={tournament.entry_fee}
                    className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
                  />
                </div>
                <div>
                  <label htmlFor="platformFeePercent" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                    LUNARA fee (%)
                  </label>
                  <input
                    id="platformFeePercent"
                    name="platformFeePercent"
                    type="number"
                    min={0}
                    max={30}
                    defaultValue={tournament.platform_fee_percent}
                    className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
                  />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-mute">
                The developer fee is deducted from every team payment routed through
                LUNARA. The team still pays the entry fee; the organiser receives the net.
              </p>

              <div>
                <label htmlFor="sponsorName" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                  Sponsor name
                </label>
                <input
                  id="sponsorName"
                  name="sponsorName"
                  defaultValue={tournament.sponsor_name ?? ""}
                  className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
                />
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-line bg-ink/40 p-4">
                <input
                  type="checkbox"
                  name="predictions"
                  defaultChecked={tournament.predictions_enabled}
                  className="mt-0.5 h-4 w-4 accent-lime"
                />
                <span>
                  <span className="block text-sm font-semibold text-bone">Predictions</span>
                  <span className="mt-1 block text-xs leading-relaxed text-mute">
                    Fans predict exact scores before kickoff. The leaderboard is computed
                    from results, never stored.
                  </span>
                </span>
              </label>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                className="rounded-full bg-lime px-5 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
              >
                Save details
              </button>
            </div>
          </form>

          <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
            <h2 className="font-display text-2xl tracking-wide text-bone">Lifecycle</h2>
            <p className="mt-1 text-sm text-mute">
              Draft is private. Published is visible and shareable. Live signals that the
              competition is in progress. Completed and archived are read-only signals.
            </p>

            <form action={setTournamentStatusAction} className="mt-4 flex flex-wrap items-end gap-3">
              <input type="hidden" name="tournamentId" value={id} />
              <div>
                <label htmlFor="status" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-mute">
                  Set status
                </label>
                <select
                  id="status"
                  name="status"
                  defaultValue={tournament.status}
                  className="rounded-xl border border-line bg-ink px-3 py-2.5 text-sm text-bone focus:border-lime"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="live">Live</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <button
                type="submit"
                className="rounded-full border border-line px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-bone hover:border-lime/40 hover:text-lime"
              >
                Update status
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
            <h2 className="font-display text-2xl tracking-wide text-bone">Format</h2>
            <p className="mt-1 text-sm text-mute">
              The format is fixed after creation so the fixture list stays valid. These are
              the rules being applied.
            </p>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div className="flex justify-between gap-3 rounded-lg border border-line/60 px-3 py-2">
                <dt className="text-mute">Format</dt>
                <dd className="text-right text-bone">{format.label}</dd>
              </div>
              <div className="flex justify-between gap-3 rounded-lg border border-line/60 px-3 py-2">
                <dt className="text-mute">Points</dt>
                <dd className="text-right text-bone">
                  {config.pointsWin} / {config.pointsDraw} / {config.pointsLoss}
                </dd>
              </div>
              <div className="flex justify-between gap-3 rounded-lg border border-line/60 px-3 py-2">
                <dt className="text-mute">Draw</dt>
                <dd className="text-right text-bone">{config.draw}</dd>
              </div>
              <div className="flex justify-between gap-3 rounded-lg border border-line/60 px-3 py-2">
                <dt className="text-mute">Double round</dt>
                <dd className="text-right text-bone">{config.doubleRound ? "Yes" : "No"}</dd>
              </div>
              <div className="flex justify-between gap-3 rounded-lg border border-line/60 px-3 py-2">
                <dt className="text-mute">Matchday interval</dt>
                <dd className="text-right text-bone">{config.matchdayIntervalDays} days</dd>
              </div>
              <div className="flex justify-between gap-3 rounded-lg border border-line/60 px-3 py-2">
                <dt className="text-mute">Kickoff</dt>
                <dd className="text-right text-bone">{config.kickoffTime}</dd>
              </div>
            </dl>
            <p className="mt-3 text-[11px] leading-relaxed text-mute/60">
              Tie-breakers: {config.tiebreakers.join(" → ")}. Standings recompute from
              results on every read.
            </p>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-line bg-panel p-5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime">Public link</h3>
            <p className="mt-2 break-all rounded-lg border border-line bg-ink px-3 py-2 font-mono text-[11px] text-mute">
              {publicUrl}
            </p>
            <div className="mt-3">
              <ShareButton url={publicUrl} text={`${tournament.name} — fixtures, results and table`} compact />
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-mute/60">
              {tournament.status === "draft"
                ? "Draft pages are not public. Publish before sharing."
                : "The page is live. Results appear as soon as you record them."}
            </p>
          </section>

          <section className="rounded-2xl border border-line bg-panel p-5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-mute">At a glance</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-mute">Created</dt>
                <dd className="text-right text-bone">{formatDate(tournament.created_at)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-mute">Entry fee</dt>
                <dd className="text-right text-bone">{formatNaira(tournament.entry_fee)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-mute">Slug</dt>
                <dd className="max-w-[170px] truncate text-right font-mono text-[11px] text-mute">
                  {tournament.slug}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-red/20 bg-red/5 p-5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-red">Careful</h3>
            {tournament.status === "draft" ? (
              <>
                <p className="mt-2 text-xs leading-relaxed text-mute">
                  This tournament has never been published. Deleting the draft removes
                  its teams, fixtures, fees and payment links for good.
                </p>
                <form action={deleteTournamentAction} className="mt-4">
                  <input type="hidden" name="tournamentId" value={id} />
                  <button
                    type="submit"
                    className="rounded-full border border-red/40 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-red hover:bg-red/10"
                  >
                    Delete draft
                  </button>
                </form>
              </>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-mute">
                Published competitions cannot be deleted. Archive it to hide the page
                from the public while keeping the record, results and fees intact.
              </p>
            )}
            <Link
              href={`/app/t/${id}/fixtures`}
              className="mt-3 inline-flex text-[10px] font-bold uppercase tracking-[0.12em] text-mute hover:text-bone"
            >
              Fixture list →
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

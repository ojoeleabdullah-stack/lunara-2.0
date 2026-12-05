import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrganizer } from "@/lib/auth";
import { markFeeAction } from "@/lib/actions";
import { getFeeEntries, getFeeStatus, getTeams, getTournamentForOrg } from "@/lib/queries";
import { formatDate, formatNaira } from "@/lib/format-utils";
import { appUrl } from "@/lib/config";
import { ensurePaymentLinks, paymentShareText } from "@/lib/payments";
import { Flash } from "@/components/Flash";
import { ManageHeader } from "@/components/ManageHeader";
import { ShareButton } from "@/components/ShareButton";

export const dynamic = "force-dynamic";

export default async function FeesPage({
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

  const [teams, fees, entries, messages, links] = await Promise.all([
    getTeams(id),
    getFeeStatus(id),
    getFeeEntries(id),
    searchParams,
    ensurePaymentLinks(id),
  ]);

  const expected = tournament.entry_fee * teams.length;
  const collected = fees.reduce((sum, fee) => sum + Number(fee.paid), 0);
  const outstanding = Math.max(0, expected - collected);
  const paidTeams = fees.filter((fee) => tournament.entry_fee > 0 && Number(fee.paid) >= tournament.entry_fee).length;
  const partialTeams = fees.filter(
    (fee) => Number(fee.paid) > 0 && Number(fee.paid) < tournament.entry_fee,
  ).length;
  const platformFee = Math.round((collected * tournament.platform_fee_percent) / 100);
  const organiserNet = collected - platformFee;
  const linkByTeam = new Map(links.map((link) => [link.team_id, link]));
  const baseUrl = appUrl();

  return (
    <div>
      <ManageHeader tournament={tournament} active="fees" />
      <div className="mt-6">
        <Flash ok={messages.ok} error={messages.error} />
      </div>

      {tournament.entry_fee === 0 ? (
        <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
          <p className="font-display text-3xl tracking-wide text-bone">NO ENTRY FEE SET.</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-mute">
            Add an entry fee in Settings to start tracking who has paid. LUNARA records
            cash; it does not hold or process it.
          </p>
          <Link
            href={`/app/t/${id}/settings`}
            className="mt-5 inline-flex rounded-full bg-lime px-5 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
          >
            Open settings →
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-5">
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                ["Expected", formatNaira(expected)],
                ["Collected", formatNaira(collected)],
                ["Outstanding", formatNaira(outstanding)],
                ["LUNARA fee", formatNaira(platformFee)],
                ["Organiser net", formatNaira(organiserNet)],
                ["Teams paid", `${paidTeams}/${teams.length}`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-line bg-panel px-4 py-4">
                  <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-mute">{label}</p>
                  <p className="mt-1.5 font-display text-2xl leading-none text-bone">{value}</p>
                </div>
              ))}
            </section>
            <p className="text-xs leading-relaxed text-mute">
              LUNARA keeps {tournament.platform_fee_percent}% of every payment routed through
              the platform. Teams pay the entry fee; the organiser receives{" "}
              {formatNaira(organiserNet)} of the {formatNaira(collected)} collected so far.
            </p>

            <section className="overflow-hidden rounded-2xl border border-line bg-panel">
              <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5">
                <h2 className="font-display text-2xl tracking-wide text-bone">Teams</h2>
                <span className="text-[10px] uppercase tracking-[0.12em] text-mute">
                  {formatNaira(tournament.entry_fee)} per team
                </span>
              </div>

              <div className="divide-y divide-line/60">
                {fees.length === 0 && (
                  <p className="px-4 py-8 text-center text-sm text-mute">Add teams first.</p>
                )}

                {fees.map((fee) => {
                  const paid = Number(fee.paid);
                  const isPaid = paid >= tournament.entry_fee;
                  const isPartial = paid > 0 && !isPaid;
                  const remaining = Math.max(0, tournament.entry_fee - paid);

                  return (
                    <div key={fee.team_id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold text-bone">{fee.team_name}</p>
                          {isPaid ? (
                            <span className="rounded-full border border-lime/30 bg-lime/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-lime">
                              Paid
                            </span>
                          ) : isPartial ? (
                            <span className="rounded-full border border-amber/30 bg-amber/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-amber">
                              Part paid
                            </span>
                          ) : (
                            <span className="rounded-full border border-line bg-ink px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-mute">
                              Unpaid
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-mute">
                          {formatNaira(paid)} of {formatNaira(tournament.entry_fee)}
                          {fee.last_paid_at ? ` · last record ${formatDate(fee.last_paid_at)}` : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {linkByTeam.get(fee.team_id) && (
                          <ShareButton
                            compact
                            url={`${baseUrl}/pay/${linkByTeam.get(fee.team_id)!.token}`}
                            text={paymentShareText(
                              tournament.name,
                              fee.team_name,
                              Math.max(0, tournament.entry_fee - paid),
                              `${baseUrl}/pay/${linkByTeam.get(fee.team_id)!.token}`,
                            )}
                          />
                        )}
                        {!isPaid && (
                          <form action={markFeeAction} className="flex items-center gap-2">
                            <input type="hidden" name="tournamentId" value={id} />
                            <input type="hidden" name="teamId" value={fee.team_id} />
                            <select
                              name="method"
                              className="rounded-lg border border-line bg-ink px-2 py-1.5 text-[10px] text-bone focus:border-lime"
                            >
                              <option value="cash">Cash</option>
                              <option value="transfer">Transfer</option>
                            </select>
                            <button
                              type="submit"
                              className="rounded-full bg-bone px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink hover:bg-lime"
                            >
                              Mark {formatNaira(remaining)} paid
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-line bg-panel">
              <div className="border-b border-line/70 px-4 py-3.5">
                <h2 className="font-display text-2xl tracking-wide text-bone">Audit trail</h2>
                <p className="mt-1 text-xs text-mute">
                  Every entry is attributed and timestamped. Cash stays cash; the record is
                  the upgrade.
                </p>
              </div>
              <div className="divide-y divide-line/60">
                {entries.length === 0 && (
                  <p className="px-4 py-8 text-center text-sm text-mute">No payments recorded yet.</p>
                )}
                {entries.map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate text-bone/90">{entry.team_name}</p>
                      <p className="text-[10px] uppercase tracking-[0.1em] text-mute">
                        {entry.method} · {entry.actor_name ?? "Unknown"} ·{" "}
                        {formatDate(entry.recorded_at, {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-bone">{formatNaira(entry.amount)}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <aside className="space-y-4">
            <section className="rounded-2xl border border-line bg-panel p-5">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime">How this works</h3>
              <p className="mt-2 text-sm leading-relaxed text-mute">
                Every payment runs through LUNARA. Share a team&apos;s link so they can pay
                by card, transfer or cash. LUNARA records the gross, keeps its developer
                fee, and credits you the net.
              </p>
              <p className="mt-3 text-xs leading-relaxed text-mute/60">
                Card payments confirm automatically. Cash and transfer are confirmed by
                you. Partial payments are tracked until the balance is cleared.
              </p>
              <Link
                href={`/app/t/${id}/payments`}
                className="mt-4 inline-flex text-[10px] font-bold uppercase tracking-[0.12em] text-lime hover:text-bone"
              >
                Open payments →
              </Link>
            </section>

            <section className="rounded-2xl border border-line bg-panel p-5">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-mute">Summary</h3>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-mute">Teams paid</dt>
                  <dd className="text-bone">{paidTeams}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-mute">Part paid</dt>
                  <dd className="text-bone">{partialTeams}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-mute">Unpaid</dt>
                  <dd className="text-bone">{teams.length - paidTeams - partialTeams}</dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-line pt-2">
                  <dt className="text-mute">Outstanding</dt>
                  <dd className="text-amber">{formatNaira(outstanding)}</dd>
                </div>
              </dl>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

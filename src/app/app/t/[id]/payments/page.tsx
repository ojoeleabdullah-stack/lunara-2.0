import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrganizer } from "@/lib/auth";
import { cancelPaymentAction, confirmPaymentAction } from "@/lib/actions";
import { getFeeStatus, getTeams, getTournamentForOrg } from "@/lib/queries";
import {
  ensurePaymentLinks,
  getPaymentSummary,
  listPayments,
  paymentShareText,
  paystackEnabled,
} from "@/lib/payments";
import { appUrl } from "@/lib/config";
import { formatDate, formatNaira } from "@/lib/format-utils";
import { Flash } from "@/components/Flash";
import { ManageHeader } from "@/components/ManageHeader";
import { ShareButton } from "@/components/ShareButton";

export const dynamic = "force-dynamic";

const STATUS_STYLES: Record<string, string> = {
  paid: "border-lime/30 bg-lime/10 text-lime",
  pending: "border-amber/30 bg-amber/10 text-amber",
  failed: "border-red/30 bg-red/10 text-red",
  cancelled: "border-line bg-ink text-mute",
};

export default async function PaymentsPage({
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

  const [teams, fees, links, payments, summary, messages] = await Promise.all([
    getTeams(id),
    getFeeStatus(id),
    ensurePaymentLinks(id),
    listPayments(id),
    getPaymentSummary(id),
    searchParams,
  ]);

  const baseUrl = appUrl();
  const linkByTeam = new Map(links.map((link) => [link.team_id, link]));
  const feeByTeam = new Map(fees.map((fee) => [fee.team_id, Number(fee.paid)]));
  const pending = payments.filter((payment) => payment.status === "pending");

  return (
    <div>
      <ManageHeader tournament={tournament} active="payments" />
      <div className="mt-6">
        <Flash ok={messages.ok} error={messages.error} />
      </div>

      {tournament.entry_fee === 0 ? (
        <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
          <p className="font-display text-3xl tracking-wide text-bone">NO PAYMENTS YET.</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-mute">
            Set an entry fee in Settings. LUNARA then creates a payment link for every
            team, with card, transfer and cash all recorded in one ledger.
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
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Paid gross", formatNaira(summary.gross)],
                ["LUNARA fee", formatNaira(summary.platformFee)],
                ["Organiser net", formatNaira(summary.net)],
                ["Pending", String(summary.pendingCount)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-line bg-panel px-4 py-4">
                  <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-mute">
                    {label}
                  </p>
                  <p className="mt-1.5 font-display text-2xl leading-none text-bone">{value}</p>
                </div>
              ))}
            </section>

            <section className="overflow-hidden rounded-2xl border border-line bg-panel">
              <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5">
                <div>
                  <h2 className="font-display text-2xl tracking-wide text-bone">
                    Team payment links
                  </h2>
                  <p className="mt-1 text-xs text-mute">
                    Each link shows the amount due and lets the team pay by card,
                    transfer or cash. Share it on WhatsApp.
                  </p>
                </div>
                <span className="text-[10px] uppercase tracking-[0.12em] text-mute">
                  {links.length} links
                </span>
              </div>

              <div className="divide-y divide-line/60">
                {teams.length === 0 && (
                  <p className="px-4 py-8 text-center text-sm text-mute">Add teams first.</p>
                )}
                {teams.map((team) => {
                  const link = linkByTeam.get(team.id);
                  const paid = feeByTeam.get(team.id) ?? 0;
                  const due = Math.max(0, tournament.entry_fee - paid);
                  const url = link ? `${baseUrl}/pay/${link.token}` : "";
                  return (
                    <div
                      key={team.id}
                      className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-bone">{team.name}</p>
                        <p className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-mute">
                          {due > 0 ? `${formatNaira(due)} due` : "Paid in full"}
                          {link ? ` · /pay/${link.token.slice(0, 8)}…` : ""}
                        </p>
                      </div>
                      {link && (
                        <ShareButton
                          compact
                          url={url}
                          text={paymentShareText(tournament.name, team.name, due, url)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-line bg-panel">
              <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5">
                <h2 className="font-display text-2xl tracking-wide text-bone">Payments</h2>
                <span className="text-[10px] uppercase tracking-[0.12em] text-mute">
                  {payments.length} records
                </span>
              </div>

              <div className="divide-y divide-line/60">
                {payments.length === 0 && (
                  <p className="px-4 py-8 text-center text-sm text-mute">
                    No payments started yet. Share a team link to get the first one.
                  </p>
                )}
                {payments.map((payment) => (
                  <div key={payment.id} className="flex flex-col gap-3 px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-bone">
                          {payment.team_name ?? "Team"}{" "}
                          <span className="font-normal text-mute">· {payment.method}</span>
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-mute">
                          {payment.reference}
                          {payment.payer_name ? ` · ${payment.payer_name}` : ""}
                          {payment.payer_phone ? ` · ${payment.payer_phone}` : ""}
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] ${STATUS_STYLES[payment.status] ?? STATUS_STYLES.cancelled}`}
                      >
                        {payment.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                      <p className="text-mute">
                        Gross <span className="text-bone">{formatNaira(payment.gross_amount)}</span>
                        {" · "}LUNARA{" "}
                        <span className="text-lime">{formatNaira(payment.platform_fee)}</span>
                        {" · "}Net <span className="text-bone">{formatNaira(payment.net_amount)}</span>
                        {" · "}
                        {payment.paid_at
                          ? formatDate(payment.paid_at, {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : formatDate(payment.created_at, {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                      </p>

                      {payment.status === "pending" && (
                        <div className="flex items-center gap-2">
                          <form action={confirmPaymentAction}>
                            <input type="hidden" name="tournamentId" value={id} />
                            <input type="hidden" name="paymentId" value={payment.id} />
                            <button
                              type="submit"
                              className="rounded-full bg-lime px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-ink hover:bg-lime-dim"
                            >
                              Confirm received
                            </button>
                          </form>
                          <form action={cancelPaymentAction}>
                            <input type="hidden" name="tournamentId" value={id} />
                            <input type="hidden" name="paymentId" value={payment.id} />
                            <button
                              type="submit"
                              className="rounded-full border border-line px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-mute hover:border-red/40 hover:text-red"
                            >
                              Cancel
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <aside className="space-y-4">
            <section className="rounded-2xl border border-line bg-panel p-5">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime">
                How LUNARA earns
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-mute">
                The team pays the entry fee. LUNARA keeps{" "}
                <span className="text-bone">{tournament.platform_fee_percent}%</span> as the
                developer fee and credits the organiser the rest. The split is stored on
                every payment, not calculated later.
              </p>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-mute">Card payments</dt>
                  <dd className="text-right text-bone">
                    {paystackEnabled() ? "Live" : "Not configured"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-mute">Pending confirmation</dt>
                  <dd className="text-right text-amber">{pending.length}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-mute">Paid records</dt>
                  <dd className="text-right text-bone">{summary.paidCount}</dd>
                </div>
              </dl>
              {!paystackEnabled() && (
                <p className="mt-3 rounded-lg border border-line bg-ink px-3 py-2 text-[11px] leading-relaxed text-mute">
                  Add <span className="font-mono text-bone">PAYSTACK_SECRET_KEY</span> to
                  enable card payments. Transfer and cash already work.
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-line bg-panel p-5">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-mute">
                Public payment page
              </h3>
              <p className="mt-2 break-all rounded-lg border border-line bg-ink px-3 py-2 font-mono text-[11px] text-mute">
                {baseUrl}/pay/t/{tournament.slug}
              </p>
              <div className="mt-3">
                <ShareButton
                  compact
                  url={`${baseUrl}/pay/t/${tournament.slug}`}
                  text={`${tournament.name} — pay your entry fee through LUNARA`}
                />
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-mute/60">
                Share this once and every team can find their own payment link.
              </p>
            </section>

            <section className="rounded-2xl border border-line bg-panel p-5">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-mute">
                Settlement
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-mute">
                LUNARA settles the organiser net after the competition. Cash and transfer
                are recorded here so the split stays auditable even when money changes
                hands offline.
              </p>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

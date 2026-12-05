import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getPaymentContextByToken, paystackEnabled } from "@/lib/payments";
import { formatDate, formatNaira } from "@/lib/format-utils";
import { PublicHeader } from "@/components/PublicHeader";

export const dynamic = "force-dynamic";

type Params = { token: string };
type Search = { ok?: string; error?: string; ref?: string };

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { token } = await params;
  const context = await getPaymentContextByToken(token);
  if (!context) return { title: "Payment link not found — LUNARA" };
  return {
    title: `Pay ${context.team.name} — ${context.tournament.name} — LUNARA`,
    description: `Pay the ${context.tournament.name} entry fee through LUNARA.`,
    robots: { index: false, follow: false },
  };
}

export default async function PublicPaymentPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}) {
  const { token } = await params;
  const messages = await searchParams;
  const context = await getPaymentContextByToken(token);
  if (!context) notFound();

  const user = await getSessionUser();
  const ownerPreview = Boolean(user && user.orgId === context.tournament.org_id);
  if (context.tournament.status === "draft" && !ownerPreview) notFound();
  if (context.tournament.status === "archived") notFound();

  const { tournament, team } = context;
  const bankName = process.env.LUNARA_BANK_NAME;
  const accountName = process.env.LUNARA_ACCOUNT_NAME;
  const accountNumber = process.env.LUNARA_ACCOUNT_NUMBER;
  const hasBankDetails = Boolean(bankName && accountName && accountNumber);
  const cardEnabled = paystackEnabled();
  const paidInFull = context.outstanding <= 0;
  const latestPaid = context.payments.find((payment) => payment.status === "paid");
  const pending = context.payments.filter((payment) => payment.status === "pending");

  return (
    <div className="min-h-screen">
      <PublicHeader />

      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:py-12">
        <Link
          href={`/t/${tournament.slug}`}
          className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute hover:text-bone"
        >
          ← {tournament.name}
        </Link>

        <section className="mt-4 overflow-hidden rounded-3xl border border-line bg-panel">
          <div className="relative border-b border-line px-5 py-6 sm:px-8">
            <div className="pitch-grid absolute inset-0 opacity-30" />
            <div className="relative">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime">
                Entry fee payment
              </p>
              <h1 className="mt-2 font-display text-4xl leading-none tracking-tight text-bone sm:text-5xl">
                {team.name}
              </h1>
              <p className="mt-2 text-sm text-mute">
                {tournament.name} · {context.org_name}
              </p>
            </div>
          </div>

          <div className="grid gap-6 px-5 py-6 sm:px-8 lg:grid-cols-[1fr_260px]">
            <div className="min-w-0">
              {messages.ok && (
                <div className="mb-5 rounded-xl border border-lime/30 bg-lime/10 px-4 py-3 text-sm text-lime">
                  {messages.ok === "started"
                    ? "Payment started. Keep the reference below — your organiser confirms it once received."
                    : messages.ok === "paid"
                      ? "Payment confirmed by Paystack. LUNARA has recorded it and the organiser has been credited."
                      : messages.ok}
                  {messages.ref ? (
                    <span className="mt-1 block font-mono text-[11px] text-bone">
                      Reference: {messages.ref}
                    </span>
                  ) : null}
                </div>
              )}
              {messages.error && (
                <div className="mb-5 rounded-xl border border-red/30 bg-red/10 px-4 py-3 text-sm text-red">
                  {messages.error}
                </div>
              )}

              {paidInFull ? (
                <div className="rounded-2xl border border-lime/30 bg-lime/10 p-5">
                  <p className="font-display text-2xl tracking-wide text-lime">PAID IN FULL.</p>
                  <p className="mt-1 text-sm text-bone/80">
                    {team.name} has no balance on this competition.
                  </p>
                  {latestPaid && (
                    <p className="mt-2 text-xs text-mute">
                      Last payment {formatDate(latestPaid.paid_at ?? latestPaid.created_at)} ·{" "}
                      {latestPaid.reference}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <div className="rounded-2xl border border-line bg-ink/40 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">
                      Amount due
                    </p>
                    <p className="mt-1 font-display text-4xl leading-none text-bone">
                      {formatNaira(context.outstanding)}
                    </p>
                    <p className="mt-1 text-xs text-mute">
                      Entry fee {formatNaira(tournament.entry_fee)}
                      {context.paid_total > 0
                        ? ` · ${formatNaira(context.paid_total)} already recorded`
                        : ""}
                    </p>
                  </div>

                  <form
                    action="/api/payments/intent"
                    method="post"
                    className="mt-5 space-y-4"
                  >
                    <input type="hidden" name="token" value={token} />

                    <fieldset>
                      <legend className="mb-2 block text-[10px] font-bold uppercase tracking-[0.16em] text-mute">
                        How will you pay?
                      </legend>
                      <div className="grid gap-2">
                        {cardEnabled && (
                          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-ink px-4 py-3 hover:border-lime/40">
                            <input
                              type="radio"
                              name="method"
                              value="paystack"
                              defaultChecked
                              className="mt-1 h-4 w-4 accent-lime"
                            />
                            <span>
                              <span className="block text-sm font-semibold text-bone">
                                Card — Paystack
                              </span>
                              <span className="mt-0.5 block text-xs text-mute">
                                Pay now. Confirmed automatically by LUNARA.
                              </span>
                            </span>
                          </label>
                        )}
                        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-ink px-4 py-3 hover:border-lime/40">
                          <input
                            type="radio"
                            name="method"
                            value="transfer"
                            defaultChecked={!cardEnabled}
                            className="mt-1 h-4 w-4 accent-lime"
                          />
                          <span>
                            <span className="block text-sm font-semibold text-bone">
                              Bank transfer
                            </span>
                            <span className="mt-0.5 block text-xs text-mute">
                              Transfer to LUNARA, then your organiser confirms it.
                            </span>
                          </span>
                        </label>
                        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-ink px-4 py-3 hover:border-lime/40">
                          <input
                            type="radio"
                            name="method"
                            value="cash"
                            className="mt-1 h-4 w-4 accent-lime"
                          />
                          <span>
                            <span className="block text-sm font-semibold text-bone">Cash</span>
                            <span className="mt-0.5 block text-xs text-mute">
                              Hand the fee to your organiser. They confirm it in LUNARA.
                            </span>
                          </span>
                        </label>
                      </div>
                    </fieldset>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="payerName"
                          className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.14em] text-mute"
                        >
                          Your name (optional)
                        </label>
                        <input
                          id="payerName"
                          name="payerName"
                          autoComplete="name"
                          className="w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-sm text-bone outline-none placeholder:text-mute/40 focus:border-lime"
                          placeholder="Team manager"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="payerPhone"
                          className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.14em] text-mute"
                        >
                          Phone (optional)
                        </label>
                        <input
                          id="payerPhone"
                          name="payerPhone"
                          inputMode="tel"
                          autoComplete="tel"
                          className="w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-sm text-bone outline-none placeholder:text-mute/40 focus:border-lime"
                          placeholder="080…"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="note"
                        className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.14em] text-mute"
                      >
                        Note (optional)
                      </label>
                      <input
                        id="note"
                        name="note"
                        className="w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-sm text-bone outline-none placeholder:text-mute/40 focus:border-lime"
                        placeholder="Anything the organiser should know"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full rounded-full bg-lime px-5 py-3.5 text-xs font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
                    >
                      Continue with payment
                    </button>
                    <p className="text-center text-[11px] leading-relaxed text-mute/70">
                      LUNARA routes the payment to the organiser and keeps a developer fee.
                      Card details are handled by Paystack and never stored by LUNARA.
                    </p>
                  </form>

                  {hasBankDetails && (
                    <div className="mt-5 rounded-xl border border-line bg-ink/40 p-4 text-xs text-mute">
                      <p className="font-bold uppercase tracking-[0.14em] text-bone">
                        LUNARA collection account
                      </p>
                      <p className="mt-2">
                        {accountName} · {bankName} ·{" "}
                        <span className="font-mono text-bone">{accountNumber}</span>
                      </p>
                      <p className="mt-1">
                        Use the payment reference as the transfer narration.
                      </p>
                    </div>
                  )}

                  {pending.length > 0 && (
                    <div className="mt-5 rounded-xl border border-amber/30 bg-amber/10 p-4 text-xs text-amber">
                      <p className="font-bold uppercase tracking-[0.14em]">
                        Waiting for confirmation
                      </p>
                      <p className="mt-1">
                        {pending.length} payment{pending.length === 1 ? "" : "s"} started. Your
                        organiser will confirm once the money is received.
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>

            <aside className="space-y-4">
              <section className="rounded-2xl border border-line bg-ink/30 p-4">
                <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">
                  Competition
                </h2>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-mute">Team</dt>
                    <dd className="text-right text-bone">{team.name}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-mute">Organiser</dt>
                    <dd className="text-right text-bone">{context.org_name}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-mute">Venue</dt>
                    <dd className="text-right text-bone">{tournament.venue ?? "TBC"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-mute">Entry fee</dt>
                    <dd className="text-right text-bone">{formatNaira(tournament.entry_fee)}</dd>
                  </div>
                </dl>
                <Link
                  href={`/t/${tournament.slug}`}
                  className="mt-4 inline-flex text-[10px] font-bold uppercase tracking-[0.12em] text-lime hover:text-bone"
                >
                  View fixtures & table →
                </Link>
              </section>

              <section className="rounded-2xl border border-line bg-panel p-4">
                <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">
                  Payment history
                </h2>
                {context.payments.length === 0 ? (
                  <p className="mt-2 text-xs text-mute">No payments recorded yet.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {context.payments.slice(0, 6).map((payment) => (
                      <li key={payment.id} className="text-xs">
                        <div className="flex justify-between gap-2">
                          <span className="text-bone">{formatNaira(payment.gross_amount)}</span>
                          <span className="uppercase tracking-[0.08em] text-mute">
                            {payment.status}
                          </span>
                        </div>
                        <p className="font-mono text-[10px] text-mute/70">{payment.reference}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </aside>
          </div>
        </section>

        <p className="mt-5 text-center text-[11px] leading-relaxed text-mute/60">
          Payments are recorded by LUNARA. Player data is handled under the NDPA 2023.
        </p>
      </main>
    </div>
  );
}

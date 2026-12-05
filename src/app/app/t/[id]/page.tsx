import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrganizer } from "@/lib/auth";
import { getFeeStatus, getFixtures, getSquads, getTeams, getTournamentForOrg } from "@/lib/queries";
import { formatDate, formatKickoff, formatNaira } from "@/lib/format-utils";
import { getFormat } from "@/lib/format";
import { appUrl } from "@/lib/config";
import { ManageHeader } from "@/components/ManageHeader";
import { ShareButton } from "@/components/ShareButton";
import { StatusBadge } from "@/components/StatusBadge";

export const dynamic = "force-dynamic";

export default async function OverviewPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireOrganizer();
  const { id } = await params;
  const tournament = await getTournamentForOrg(id, user.orgId);
  if (!tournament) notFound();

  const [teams, fixtures, squads, fees] = await Promise.all([
    getTeams(id),
    getFixtures(id),
    getSquads(id),
    getFeeStatus(id),
  ]);

  const completed = fixtures.filter((f) => f.status === "completed" || f.status === "awarded");
  const next = fixtures.find(
    (f) => f.status === "scheduled" && f.home_team_id && f.away_team_id,
  );
  const collected = fees.reduce((sum, fee) => sum + Number(fee.paid), 0);
  const expected = tournament.entry_fee * teams.length;
  const baseUrl = appUrl();
  const publicUrl = `${baseUrl}/t/${tournament.slug}`;
  const payUrl = `${baseUrl}/pay/t/${tournament.slug}`;
  const shareText =
    tournament.entry_fee > 0
      ? `${tournament.name} — fixtures, results and table. Entry fee ₦${tournament.entry_fee.toLocaleString("en-NG")} per team. Pay through LUNARA: ${payUrl}`
      : `${tournament.name} — fixtures, results and table`;
  const format = getFormat(tournament.format);

  const steps = [
    { done: teams.length >= 2, label: "Add at least two teams", href: `/app/t/${id}/teams` },
    { done: fixtures.length > 0, label: "Generate the fixture list", href: `/app/t/${id}/fixtures` },
    { done: completed.length > 0, label: "Record a result", href: `/app/t/${id}/fixtures` },
    { done: tournament.status !== "draft", label: "Publish the public page", href: `/app/t/${id}/settings` },
  ];

  return (
    <div>
      <ManageHeader tournament={tournament} active="overview" />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Teams", teams.length],
              ["Players", squads.length],
              ["Fixtures", fixtures.length],
              ["Played", completed.length],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-2xl border border-line bg-panel px-4 py-4">
                <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-mute">{label}</p>
                <p className="mt-1.5 font-display text-3xl leading-none text-bone">{value}</p>
              </div>
            ))}
          </section>

          <section className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl tracking-wide text-bone">Next up</h2>
              <Link
                href={`/app/t/${id}/fixtures`}
                className="text-[10px] font-bold uppercase tracking-[0.14em] text-lime hover:underline"
              >
                All fixtures →
              </Link>
            </div>

            {next ? (
              <div className="mt-4 flex flex-col gap-4 rounded-xl border border-line bg-ink/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-mute">
                    {formatKickoff(next.kickoff_at)}
                  </p>
                  <p className="mt-1 font-display text-2xl tracking-wide text-bone">
                    {next.home_name} <span className="text-mute">v</span> {next.away_name}
                  </p>
                  <p className="mt-1 text-xs text-mute">{next.venue ?? tournament.venue ?? "Venue TBC"}</p>
                </div>
                <Link
                  href={`/app/t/${id}/match/${next.id}`}
                  className="shrink-0 rounded-full bg-lime px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
                >
                  Open match console →
                </Link>
              </div>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-mute">
                {fixtures.length === 0
                  ? "No fixtures yet. Generate them once the teams are in."
                  : "No scheduled match with both teams known."}
              </p>
            )}

            {completed.length > 0 && (
              <div className="mt-4 border-t border-line/70 pt-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">Latest results</p>
                <div className="mt-2 space-y-2">
                  {completed.slice(-3).reverse().map((fixture) => (
                    <Link
                      key={fixture.id}
                      href={`/app/t/${id}/match/${fixture.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-line/60 px-3 py-2 text-sm hover:border-lime/30"
                    >
                      <span className="truncate text-bone/90">
                        {fixture.home_name ?? "TBD"} <span className="text-mute">v</span>{" "}
                        {fixture.away_name ?? "TBD"}
                      </span>
                      <span className="shrink-0 font-mono text-bone">
                        {fixture.home_score}–{fixture.away_score}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-panel p-5">
            <h2 className="font-display text-2xl tracking-wide text-bone">Set-up checklist</h2>
            <div className="mt-4 space-y-2">
              {steps.map((step) => (
                <Link
                  key={step.label}
                  href={step.href}
                  className="flex items-center gap-3 rounded-lg border border-line/60 px-3 py-2.5 text-sm transition hover:border-lime/30"
                >
                  <span
                    className={`grid h-5 w-5 place-items-center rounded-full border text-[10px] ${
                      step.done
                        ? "border-lime/40 bg-lime/15 text-lime"
                        : "border-line text-mute/50"
                    }`}
                  >
                    {step.done ? "✓" : ""}
                  </span>
                  <span className={step.done ? "text-mute line-through" : "text-bone"}>{step.label}</span>
                </Link>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-line bg-panel p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime">Public page</h3>
              <StatusBadge status={tournament.status} />
            </div>
            <p className="mt-2 break-all rounded-lg border border-line bg-ink px-3 py-2 font-mono text-[11px] text-mute">
              {publicUrl}
            </p>
            <div className="mt-3">
              <ShareButton url={publicUrl} text={shareText} compact />
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-mute/60">
              {tournament.status === "draft"
                ? "This page is a draft. Publish it in Settings before sharing."
                : "Anyone with this link can follow the competition without signing in."}
            </p>
          </section>

          <section className="rounded-2xl border border-line bg-panel p-5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-mute">Entry fees</h3>
            <div className="mt-3 flex items-end justify-between gap-3">
              <div>
                <p className="font-display text-3xl text-bone">{formatNaira(collected)}</p>
                <p className="text-[10px] uppercase tracking-[0.12em] text-mute">
                  of {formatNaira(expected)} expected
                </p>
              </div>
              <Link
                href={`/app/t/${id}/fees`}
                className="text-[10px] font-bold uppercase tracking-[0.12em] text-lime hover:underline"
              >
                Record →
              </Link>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-lime"
                style={{ width: `${expected > 0 ? Math.min(100, (collected / expected) * 100) : 0}%` }}
              />
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-mute/60">
              Every payment runs through LUNARA: card, transfer or cash. The ledger keeps
              the developer fee and your net split on every record.
            </p>
            <div className="mt-3 flex gap-3">
              <Link
                href={`/app/t/${id}/fees`}
                className="text-[10px] font-bold uppercase tracking-[0.12em] text-lime hover:underline"
              >
                Entry fees →
              </Link>
              <Link
                href={`/app/t/${id}/payments`}
                className="text-[10px] font-bold uppercase tracking-[0.12em] text-mute hover:text-bone"
              >
                Payments →
              </Link>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-panel p-5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-mute">Competition</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-mute">Format</dt>
                <dd className="text-right text-bone">{format.label}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-mute">Starts</dt>
                <dd className="text-right text-bone">
                  {tournament.starts_on ? formatDate(tournament.starts_on) : "TBC"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-mute">Entry fee</dt>
                <dd className="text-right text-bone">{formatNaira(tournament.entry_fee)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-mute">Predictions</dt>
                <dd className="text-right text-bone">{tournament.predictions_enabled ? "On" : "Off"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-mute">Sponsor</dt>
                <dd className="text-right text-bone">{tournament.sponsor_name ?? "—"}</dd>
              </div>
            </dl>
            <Link
              href={`/app/t/${id}/settings`}
              className="mt-4 inline-flex w-full items-center justify-center rounded-full border border-line px-4 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-mute hover:border-lime/40 hover:text-lime"
            >
              Edit settings
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

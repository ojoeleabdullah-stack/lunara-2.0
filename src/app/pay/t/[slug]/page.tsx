import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getPaymentPortal } from "@/lib/payments";
import { formatNaira } from "@/lib/format-utils";
import { PublicHeader } from "@/components/PublicHeader";

export const dynamic = "force-dynamic";

type Params = { slug: string };

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  const portal = await getPaymentPortal(slug);
  if (!portal) return { title: "Payments not found — LUNARA" };
  return {
    title: `Pay entry fee — ${portal.tournament.name} — LUNARA`,
    description: `Find your team and pay the ${portal.tournament.name} entry fee through LUNARA.`,
    robots: { index: false, follow: false },
  };
}

export default async function PaymentPortalPage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { slug } = await params;
  const portal = await getPaymentPortal(slug);
  if (!portal) notFound();

  const user = await getSessionUser();
  const ownerPreview = Boolean(user && user.orgId === portal.tournament.org_id);
  if (portal.tournament.status === "draft" && !ownerPreview) notFound();
  if (portal.tournament.status === "archived") notFound();

  const { tournament, teams } = portal;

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
                Entry fee · LUNARA
              </p>
              <h1 className="mt-2 font-display text-4xl leading-none tracking-tight text-bone sm:text-5xl">
                PAY YOUR TEAM.
              </h1>
              <p className="mt-2 max-w-xl text-sm text-mute">
                {tournament.name} · {formatNaira(tournament.entry_fee)} per team. Choose
                your team to see the balance and pay by card, transfer or cash.
              </p>
            </div>
          </div>

          <div className="divide-y divide-line/60">
            {teams.length === 0 && (
              <p className="px-5 py-10 text-center text-sm text-mute">
                Team registration has not opened yet.
              </p>
            )}
            {teams.map(({ team, link, paid, outstanding }) => (
              <Link
                key={team.id}
                href={`/pay/${link.token}`}
                className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-ink/40 sm:px-8"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-bone">{team.name}</p>
                  <p className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-mute">
                    {outstanding > 0
                      ? `${formatNaira(outstanding)} due`
                      : "Paid in full"}
                    {paid > 0 && outstanding > 0
                      ? ` · ${formatNaira(paid)} recorded`
                      : ""}
                  </p>
                </div>
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.12em] text-lime">
                  {outstanding > 0 ? "Pay →" : "View →"}
                </span>
              </Link>
            ))}
          </div>
        </section>

        <p className="mt-5 text-center text-[11px] leading-relaxed text-mute/60">
          All payments pass through LUNARA. Card details are handled by Paystack and never
          stored by LUNARA.
        </p>
      </main>
    </div>
  );
}

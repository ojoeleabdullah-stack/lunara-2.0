import Link from "next/link";
import { requireOrganizer } from "@/lib/auth";
import { listOrgTournaments } from "@/lib/queries";
import { getFormat } from "@/lib/format";
import { formatDate, formatNaira, statusLabel } from "@/lib/format-utils";
import { StatusBadge } from "@/components/StatusBadge";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireOrganizer();
  const tournaments = await listOrgTournaments(user.orgId);

  const totalTeams = tournaments.reduce((sum, t) => sum + Number(t.team_count), 0);
  const totalPlayed = tournaments.reduce((sum, t) => sum + Number(t.completed_count), 0);
  const live = tournaments.filter((t) => t.status === "live").length;

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-lime">
            {user.orgName ?? "Organiser"}
          </p>
          <h1 className="mt-2 font-display text-5xl leading-none tracking-tight text-bone">
            YOUR COMPETITIONS
          </h1>
          <p className="mt-2 text-sm text-mute">
            One record per tournament. Results are the only thing you have to enter.
          </p>
        </div>
        <Link
          href="/app/new"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-lime px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
        >
          + New tournament
        </Link>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Tournaments", tournaments.length],
          ["Live now", live],
          ["Teams", totalTeams],
          ["Results recorded", totalPlayed],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-line bg-panel px-4 py-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">{label}</p>
            <p className="mt-2 font-display text-4xl leading-none text-bone">{value}</p>
          </div>
        ))}
      </div>

      {tournaments.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-line bg-panel/40 px-6 py-14 text-center">
          <p className="font-display text-4xl tracking-wide text-bone">NO COMPETITION YET.</p>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-mute">
            Create your first tournament, add the teams, and generate the fixtures.
            The public page is live as soon as you publish.
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/app/new"
              className="rounded-full bg-lime px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
            >
              Create a tournament
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-4">
          {tournaments.map((tournament) => {
            const format = getFormat(tournament.format);
            const progress =
              Number(tournament.fixture_count) > 0
                ? Math.round((Number(tournament.completed_count) / Number(tournament.fixture_count)) * 100)
                : 0;

            return (
              <article
                key={tournament.id}
                className="group overflow-hidden rounded-2xl border border-line bg-panel transition hover:border-lime/30"
              >
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={tournament.status} />
                      <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">
                        {format.label}
                      </span>
                    </div>
                    <h2 className="mt-2 truncate font-display text-3xl tracking-wide text-bone">
                      {tournament.name}
                    </h2>
                    <p className="mt-1 text-sm text-mute">
                      {tournament.venue ?? "Venue TBC"} ·{" "}
                      {tournament.starts_on ? formatDate(tournament.starts_on) : "Dates TBC"}
                      {tournament.entry_fee > 0 ? ` · ${formatNaira(tournament.entry_fee)} entry` : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Link
                      href={`/t/${tournament.slug}`}
                      className="rounded-full border border-line px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-mute hover:border-lime/40 hover:text-lime"
                    >
                      Public page
                    </Link>
                    <Link
                      href={`/app/t/${tournament.id}`}
                      className="rounded-full bg-bone px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime"
                    >
                      Manage →
                    </Link>
                  </div>
                </div>

                <div className="grid grid-cols-3 border-t border-line/70 bg-ink/20 text-center text-xs sm:grid-cols-4">
                  <div className="border-r border-line/70 px-3 py-3">
                    <p className="font-display text-2xl text-bone">{tournament.team_count}</p>
                    <p className="text-[9px] uppercase tracking-[0.14em] text-mute">Teams</p>
                  </div>
                  <div className="border-r border-line/70 px-3 py-3">
                    <p className="font-display text-2xl text-bone">{tournament.fixture_count}</p>
                    <p className="text-[9px] uppercase tracking-[0.14em] text-mute">Fixtures</p>
                  </div>
                  <div className="border-r border-line/70 px-3 py-3 sm:border-r-0">
                    <p className="font-display text-2xl text-bone">{tournament.completed_count}</p>
                    <p className="text-[9px] uppercase tracking-[0.14em] text-mute">Played</p>
                  </div>
                  <div className="col-span-3 flex items-center gap-3 border-t border-line/70 px-4 py-3 sm:col-span-1 sm:border-t-0">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                      <div className="h-full rounded-full bg-lime" style={{ width: `${progress}%` }} />
                    </div>
                    <span className="text-[10px] text-mute">{progress}%</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="mt-8 text-xs leading-relaxed text-mute/60">
        Status flow: {["draft", "published", "live", "completed", "archived"].map(statusLabel).join(" → ")}.
        A draft page is only visible to you.
      </p>
    </div>
  );
}

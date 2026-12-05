import Link from "next/link";
import { getFormat } from "@/lib/format";
import { formatDate } from "@/lib/format-utils";
import type { TournamentRow } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";
import { TournamentTabs } from "./TournamentTabs";

export function ManageHeader({
  tournament,
  active,
}: {
  tournament: TournamentRow;
  active: string;
}) {
  const format = getFormat(tournament.format);

  return (
    <div>
      <Link
        href="/app"
        className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute hover:text-bone"
      >
        ← All competitions
      </Link>

      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={tournament.status} />
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">
              {format.label}
            </span>
            <span className="text-[10px] uppercase tracking-[0.14em] text-mute/50">
              {tournament.starts_on ? formatDate(tournament.starts_on) : "Dates TBC"}
            </span>
          </div>
          <h1 className="mt-2 truncate font-display text-4xl leading-none tracking-tight text-bone sm:text-5xl">
            {tournament.name}
          </h1>
          <p className="mt-1 text-sm text-mute">
            {tournament.venue ?? "Venue TBC"}
            {tournament.entry_fee > 0 ? ` · ₦${tournament.entry_fee.toLocaleString("en-NG")} entry` : ""}
          </p>
        </div>

        <Link
          href={`/t/${tournament.slug}`}
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-panel px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-mute hover:border-lime/40 hover:text-lime"
        >
          View public page ↗
        </Link>
      </div>

      <div className="mt-5">
        <TournamentTabs tournamentId={tournament.id} active={active} />
      </div>
    </div>
  );
}

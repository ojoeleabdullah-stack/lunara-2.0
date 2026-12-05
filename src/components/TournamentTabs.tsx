import Link from "next/link";

const TABS = [
  ["", "Overview"],
  ["teams", "Teams & squads"],
  ["fixtures", "Fixtures"],
  ["fees", "Entry fees"],
  ["payments", "Payments"],
  ["settings", "Settings"],
] as const;

export function TournamentTabs({
  tournamentId,
  active,
}: {
  tournamentId: string;
  active: string;
}) {
  return (
    <nav className="scrollbar-thin -mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
      {TABS.map(([segment, label]) => {
        const href = segment
          ? `/app/t/${tournamentId}/${segment}`
          : `/app/t/${tournamentId}`;
        const isActive = active === (segment || "overview");
        return (
          <Link
            key={segment || "overview"}
            href={href}
            className={`whitespace-nowrap border-b-2 px-3 py-3 text-xs font-bold uppercase tracking-[0.12em] transition ${
              isActive
                ? "border-lime text-lime"
                : "border-transparent text-mute hover:text-bone"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

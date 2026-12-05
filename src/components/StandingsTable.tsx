import { FormBadge } from "./StatusBadge";
import type { TableRow } from "@/lib/standings";

export function StandingsTable({ rows }: { rows: TableRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="px-4 py-8 text-center text-sm text-mute">
        No teams or results yet. The table appears once the competition starts.
      </p>
    );
  }

  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-[9px] uppercase tracking-[0.14em] text-mute">
            <th className="py-3 pl-4 pr-2 font-semibold">#</th>
            <th className="py-3 pr-2 font-semibold">Team</th>
            <th className="py-3 pr-2 text-center font-semibold">P</th>
            <th className="hidden py-3 pr-2 text-center font-semibold sm:table-cell">W</th>
            <th className="hidden py-3 pr-2 text-center font-semibold sm:table-cell">D</th>
            <th className="hidden py-3 pr-2 text-center font-semibold sm:table-cell">L</th>
            <th className="hidden py-3 pr-2 text-center font-semibold md:table-cell">GF</th>
            <th className="hidden py-3 pr-2 text-center font-semibold md:table-cell">GA</th>
            <th className="py-3 pr-2 text-center font-semibold">GD</th>
            <th className="py-3 pr-2 text-center font-semibold">Pts</th>
            <th className="hidden py-3 pr-4 text-center font-semibold lg:table-cell">Form</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/60">
          {rows.map((row) => (
            <tr key={row.teamId} className="group">
              <td className="py-3 pl-4 pr-2">
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] ${
                    row.position === 1
                      ? "bg-lime text-ink"
                      : "border border-line text-mute"
                  }`}
                >
                  {row.position}
                </span>
              </td>
              <td className="py-3 pr-2">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line bg-panel-2 font-display text-[10px] text-mute">
                    {row.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="font-medium text-bone">{row.name}</span>
                </div>
              </td>
              <td className="py-3 pr-2 text-center font-mono text-mute">{row.played}</td>
              <td className="hidden py-3 pr-2 text-center font-mono text-mute sm:table-cell">{row.won}</td>
              <td className="hidden py-3 pr-2 text-center font-mono text-mute sm:table-cell">{row.drawn}</td>
              <td className="hidden py-3 pr-2 text-center font-mono text-mute sm:table-cell">{row.lost}</td>
              <td className="hidden py-3 pr-2 text-center font-mono text-mute md:table-cell">{row.gf}</td>
              <td className="hidden py-3 pr-2 text-center font-mono text-mute md:table-cell">{row.ga}</td>
              <td className="py-3 pr-2 text-center font-mono text-bone/80">
                {row.gd > 0 ? `+${row.gd}` : row.gd}
              </td>
              <td className="py-3 pr-2 text-center font-display text-lg text-bone">{row.points}</td>
              <td className="hidden py-3 pr-4 lg:table-cell">
                <div className="flex items-center justify-center gap-1">
                  {row.form.length > 0 ? (
                    row.form.map((result, index) => <FormBadge key={index} result={result} />)
                  ) : (
                    <span className="text-[10px] text-mute/40">—</span>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

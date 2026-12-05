import Link from "next/link";
import { requireOrganizer } from "@/lib/auth";
import { createTournamentAction } from "@/lib/actions";
import { FORMAT_LIST } from "@/lib/format";
import { Flash } from "@/components/Flash";

export const dynamic = "force-dynamic";

export default async function NewTournamentPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  await requireOrganizer();
  const params = await searchParams;

  return (
    <div className="mx-auto max-w-4xl">
      <Link
        href="/app"
        className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute hover:text-bone"
      >
        ← Back to competitions
      </Link>

      <div className="mt-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-lime">New competition</p>
        <h1 className="mt-2 font-display text-5xl leading-none tracking-tight text-bone">
          SET THE COMPETITION UP.
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-mute">
          Start with the basics. You can add teams, paste squads and generate fixtures
          on the next screen. The public page is created as a draft immediately.
        </p>
      </div>

      <div className="mt-6">
        <Flash ok={params.ok} error={params.error} />
      </div>

      <form action={createTournamentAction} className="space-y-6">
        <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
          <h2 className="font-display text-2xl tracking-wide text-bone">The basics</h2>

          <div className="mt-5 grid gap-5">
            <div>
              <label htmlFor="name" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                Tournament name
              </label>
              <input
                id="name"
                name="name"
                required
                maxLength={90}
                placeholder="Lekki Estate Cup 2026"
                className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none placeholder:text-mute/40 focus:border-lime"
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
                  className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
                />
              </div>
              <div>
                <label htmlFor="endsOn" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                  Ends (optional)
                </label>
                <input
                  id="endsOn"
                  name="endsOn"
                  type="date"
                  className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="venue" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                  Main venue
                </label>
                <input
                  id="venue"
                  name="venue"
                  placeholder="Lekki Estate Pitch"
                  className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none placeholder:text-mute/40 focus:border-lime"
                />
              </div>
              <div>
                <label htmlFor="entryFee" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                  Entry fee per team (₦)
                </label>
                <input
                  id="entryFee"
                  name="entryFee"
                  inputMode="numeric"
                  defaultValue="0"
                  className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
                />
              </div>
            </div>

            <div>
              <label htmlFor="platformFeePercent" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                LUNARA developer fee (%)
              </label>
              <input
                id="platformFeePercent"
                name="platformFeePercent"
                type="number"
                min={0}
                max={30}
                defaultValue={5}
                className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
              />
              <p className="mt-2 text-xs leading-relaxed text-mute">
                Deducted from every team payment that passes through LUNARA — card,
                transfer or cash. Teams always pay the entry fee shown above.
              </p>
            </div>

            <div>
              <label htmlFor="sponsorName" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                Sponsor name (optional)
              </label>
              <input
                id="sponsorName"
                name="sponsorName"
                placeholder="Mama Nkechi Kitchen"
                className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none placeholder:text-mute/40 focus:border-lime"
              />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
          <h2 className="font-display text-2xl tracking-wide text-bone">Format</h2>
          <p className="mt-1 text-sm text-mute">
            All 13 formats from the PRD are available. The generator, table and bracket
            are computed from the same rules — pick the one your competition actually uses.
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {FORMAT_LIST.map((format, index) => (
              <label key={format.code} className="relative cursor-pointer">
                <input
                  type="radio"
                  name="format"
                  value={format.code}
                  defaultChecked={index === 0}
                  className="peer sr-only"
                />
                <div className="h-full rounded-xl border border-line bg-ink p-4 transition peer-checked:border-lime peer-checked:bg-lime/10">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold text-bone">{format.label}</p>
                    <span className="rounded-full border border-line px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] text-mute">
                      {format.code}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-mute">{format.description}</p>
                  <p className="mt-3 text-[10px] uppercase tracking-[0.12em] text-mute/60">
                    {format.minTeams}–{format.maxTeams} teams
                  </p>
                </div>
              </label>
            ))}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="kickoffTime" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                Default kickoff time
              </label>
              <input
                id="kickoffTime"
                name="kickoffTime"
                type="time"
                defaultValue="16:00"
                className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
              />
            </div>
            <div>
              <label htmlFor="matchdayIntervalDays" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                Days between matchdays
              </label>
              <input
                id="matchdayIntervalDays"
                name="matchdayIntervalDays"
                type="number"
                min={1}
                max={30}
                defaultValue={7}
                className="w-full rounded-xl border border-line bg-ink px-4 py-3 text-bone outline-none focus:border-lime"
              />
            </div>
          </div>

          <details className="mt-5 rounded-xl border border-line bg-ink/40 p-4">
            <summary className="cursor-pointer text-xs font-bold uppercase tracking-[0.14em] text-mute">
              Advanced rules
            </summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="pointsWin" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-mute">
                  Win
                </label>
                <input id="pointsWin" name="pointsWin" type="number" min={0} max={9} defaultValue={3} className="w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-bone focus:border-lime" />
              </div>
              <div>
                <label htmlFor="pointsDraw" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-mute">
                  Draw
                </label>
                <input id="pointsDraw" name="pointsDraw" type="number" min={0} max={9} defaultValue={1} className="w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-bone focus:border-lime" />
              </div>
              <div>
                <label htmlFor="pointsLoss" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-mute">
                  Loss
                </label>
                <input id="pointsLoss" name="pointsLoss" type="number" min={0} max={9} defaultValue={0} className="w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-bone focus:border-lime" />
              </div>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="draw" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-mute">
                  Draw / seeding
                </label>
                <select id="draw" name="draw" className="w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-bone focus:border-lime">
                  <option value="seeded">Seeded (team order)</option>
                  <option value="random">Random draw</option>
                </select>
              </div>
              <label className="flex items-end gap-3 pb-2 text-sm text-bone">
                <input type="checkbox" name="doubleRound" className="h-4 w-4 accent-lime" />
                Double round-robin (league formats)
              </label>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="groupSize" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-mute">
                  Group size
                </label>
                <input id="groupSize" name="groupSize" type="number" min={2} max={8} defaultValue={4} className="w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-bone focus:border-lime" />
              </div>
              <div>
                <label htmlFor="qualifiersPerGroup" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-mute">
                  Qualify per group
                </label>
                <input id="qualifiersPerGroup" name="qualifiersPerGroup" type="number" min={1} max={4} defaultValue={2} className="w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-bone focus:border-lime" />
              </div>
              <div>
                <label htmlFor="playoffTeams" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-mute">
                  Play-off teams
                </label>
                <input id="playoffTeams" name="playoffTeams" type="number" min={2} max={16} defaultValue={4} className="w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-bone focus:border-lime" />
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="splitPoint" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-mute">
                  Split after (0 = halfway)
                </label>
                <input id="splitPoint" name="splitPoint" type="number" min={0} max={32} defaultValue={0} className="w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-bone focus:border-lime" />
              </div>
              <div>
                <label htmlFor="swissRounds" className="mb-2 block text-[10px] font-bold uppercase tracking-[0.14em] text-mute">
                  Swiss rounds (0 = auto)
                </label>
                <input id="swissRounds" name="swissRounds" type="number" min={0} max={12} defaultValue={0} className="w-full rounded-lg border border-line bg-panel px-3 py-2.5 text-bone focus:border-lime" />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-5 text-sm text-bone">
              <label className="flex items-center gap-2">
                <input type="checkbox" name="awayGoals" className="h-4 w-4 accent-lime" />
                Away-goals rule
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="overallFinal" className="h-4 w-4 accent-lime" />
                Overall final (multi-group)
              </label>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-mute">
              Tie-breakers default to points → goal difference → goals for → wins → name.
              They are applied when the table is computed, never stored.
            </p>
          </details>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
          <label className="flex items-start gap-3">
            <input type="checkbox" name="predictions" className="mt-1 h-4 w-4 accent-lime" />
            <span>
              <span className="block font-semibold text-bone">Turn predictions on</span>
              <span className="mt-1 block text-xs leading-relaxed text-mute">
                Fans can predict exact scores on scheduled matches. Predictions lock at
                kickoff. You can change this later.
              </span>
            </span>
          </label>
        </section>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-mute">
            You will be taken to the tournament dashboard to add teams.
          </p>
          <div className="flex gap-2">
            <Link
              href="/app"
              className="rounded-full border border-line px-5 py-3 text-xs font-bold uppercase tracking-[0.14em] text-mute hover:text-bone"
            >
              Cancel
            </Link>
            <button
              type="submit"
              className="rounded-full bg-lime px-6 py-3 text-xs font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim"
            >
              Create tournament →
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

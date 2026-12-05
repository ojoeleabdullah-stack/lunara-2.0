"use client";

import { useState } from "react";

export function PredictionWidget({
  fixtureId,
  home,
  away,
  signedIn,
  lockAt,
}: {
  fixtureId: string;
  home: string;
  away: string;
  signedIn: boolean;
  lockAt: string | null;
}) {
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch("/api/predictions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fixtureId,
          homeScore,
          awayScore,
          name,
          phone,
        }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        error?: string;
        rank?: number;
      };

      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not save your prediction.");
        return;
      }

      setMessage(
        `You predicted ${home} ${homeScore}–${awayScore} ${away}. You are #${data.rank} on the leaderboard.`,
      );
    } catch {
      setError("Network problem. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-lime/25 bg-lime/5">
      <div className="flex items-center justify-between gap-3 border-b border-lime/20 px-4 py-3">
        <h2 className="font-display text-xl tracking-wide text-bone">Predict the score</h2>
        <span className="text-[9px] uppercase tracking-[0.14em] text-lime">
          Locks at kickoff
        </span>
      </div>

      <form onSubmit={submit} className="p-4">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <p className="truncate text-right text-xs font-semibold text-bone">{home}</p>
          <div className="flex items-center gap-1">
            <ScoreStepper value={homeScore} onChange={setHomeScore} label={`${home} score`} />
            <span className="font-display text-xl text-mute">–</span>
            <ScoreStepper value={awayScore} onChange={setAwayScore} label={`${away} score`} />
          </div>
          <p className="truncate text-xs font-semibold text-bone">{away}</p>
        </div>

        {!signedIn && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Your name"
              className="w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-sm text-bone outline-none placeholder:text-mute/40 focus:border-lime"
            />
            <input
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              inputMode="numeric"
              placeholder="080 1234 5678"
              className="w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-sm text-bone outline-none placeholder:text-mute/40 focus:border-lime"
            />
          </div>
        )}

        {error && <p className="mt-3 rounded-lg border border-red/30 bg-red/10 px-3 py-2 text-xs text-red">{error}</p>}
        {message && <p className="mt-3 rounded-lg border border-lime/30 bg-lime/10 px-3 py-2 text-xs text-lime">{message}</p>}

        {!message && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] text-mute">
              {lockAt ? "One prediction per match. Exact score = 3, correct result = 1." : "Prediction window closed."}
            </p>
            <button
              type="submit"
              disabled={loading}
              className="rounded-full bg-lime px-5 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim disabled:opacity-60"
            >
              {loading ? "Saving…" : "Submit prediction"}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}

function ScoreStepper({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
}) {
  return (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        onClick={() => onChange(Math.max(0, value - 1))}
        className="grid h-8 w-7 place-items-center rounded-l-lg border border-line text-mute hover:text-red"
      >
        −
      </button>
      <span className="grid h-8 w-9 place-items-center border-y border-line bg-ink font-display text-xl text-bone">
        {value}
      </span>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        onClick={() => onChange(Math.min(99, value + 1))}
        className="grid h-8 w-7 place-items-center rounded-r-lg border border-line text-mute hover:text-lime"
      >
        +
      </button>
    </div>
  );
}

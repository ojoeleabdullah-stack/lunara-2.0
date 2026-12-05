"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { flushQueue, queueResult, queuedResults } from "@/lib/offline-queue";

type EventType = "goal" | "own_goal" | "assist" | "yellow" | "red";

interface SquadPlayer {
  id: string;
  name: string;
  jerseyNo: number | null;
  position: string | null;
}

interface ConsoleEvent {
  key: string;
  teamId: string;
  playerId: string | null;
  playerName: string | null;
  type: EventType;
  minute: number | null;
}

interface Props {
  fixture: {
    id: string;
    status: string;
    homeScore: number | null;
    awayScore: number | null;
    penaltyHome: number | null;
    penaltyAway: number | null;
  };
  home: { id: string; name: string };
  away: { id: string; name: string };
  homeSquad: SquadPlayer[];
  awaySquad: SquadPlayer[];
  initialEvents: ConsoleEvent[];
  isKnockout: boolean;
}

function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const EVENT_LABEL: Record<EventType, string> = {
  goal: "Goal",
  own_goal: "Own goal",
  assist: "Assist",
  yellow: "Yellow card",
  red: "Red card",
};

const EVENT_DOT: Record<EventType, string> = {
  goal: "bg-lime",
  own_goal: "bg-amber",
  assist: "bg-mute",
  yellow: "bg-amber",
  red: "bg-red",
};

export function MatchConsole({
  fixture,
  home,
  away,
  homeSquad,
  awaySquad,
  initialEvents,
  isKnockout,
}: Props) {
  const router = useRouter();
  const [homeScore, setHomeScore] = useState(fixture.homeScore ?? 0);
  const [awayScore, setAwayScore] = useState(fixture.awayScore ?? 0);
  const [status, setStatus] = useState<"live" | "completed">(
    fixture.status === "live" ? "live" : "completed",
  );
  const [penaltyHome, setPenaltyHome] = useState(
    fixture.penaltyHome === null ? "" : String(fixture.penaltyHome),
  );
  const [penaltyAway, setPenaltyAway] = useState(
    fixture.penaltyAway === null ? "" : String(fixture.penaltyAway),
  );
  const [events, setEvents] = useState<ConsoleEvent[]>(initialEvents);
  const [eventType, setEventType] = useState<EventType>("goal");
  const [eventTeam, setEventTeam] = useState(home.id);
  const [eventPlayer, setEventPlayer] = useState("");
  const [eventMinute, setEventMinute] = useState("1");
  const [online, setOnline] = useState(true);
  const [queued, setQueued] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const squadFor = useMemo(
    () => (teamId: string) => (teamId === home.id ? homeSquad : awaySquad),
    [home.id, away.id, homeSquad, awaySquad],
  );

  const goalsTagged = events.filter(
    (event) => event.type === "goal" || event.type === "own_goal",
  ).length;

  useEffect(() => {
    setOnline(navigator.onLine);

    async function sync() {
      if (!navigator.onLine) {
        setQueued((await queuedResults()).length);
        return;
      }
      const summary = await flushQueue();
      setQueued(summary.remaining);
      if (summary.synced > 0) {
        setMessage(`${summary.synced} queued result${summary.synced === 1 ? "" : "s"} synced.`);
        router.refresh();
      }
      if (summary.rejected.length > 0) {
        setError(summary.rejected[0]);
      }
    }

    function goOnline() {
      setOnline(true);
      void sync();
    }
    function goOffline() {
      setOnline(false);
    }

    void sync();
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [router]);

  function addEvent() {
    const minute = Number(eventMinute);
    const player = squadFor(eventTeam).find((item) => item.id === eventPlayer);

    setEvents((current) => [
      ...current,
      {
        key: uuid(),
        teamId: eventTeam,
        playerId: eventPlayer || null,
        playerName: player?.name ?? null,
        type: eventType,
        minute: Number.isFinite(minute) ? minute : null,
      },
    ]);
    setEventPlayer("");
    setEventMinute((current) => {
      const next = Number(current) + 7;
      return String(Math.min(120, Number.isFinite(next) ? next : 1));
    });
  }

  function removeEvent(key: string) {
    setEvents((current) => current.filter((event) => event.key !== key));
  }

  async function save() {
    setSaving(true);
    setError(null);
    setMessage(null);

    const submissionId = uuid();
    const payload = {
      fixtureId: fixture.id,
      submissionId,
      homeScore,
      awayScore,
      status,
      penaltyHome:
        isKnockout && status === "completed" && homeScore === awayScore && penaltyHome !== ""
          ? Number(penaltyHome)
          : null,
      penaltyAway:
        isKnockout && status === "completed" && homeScore === awayScore && penaltyAway !== ""
          ? Number(penaltyAway)
          : null,
      events: events.map((event) => ({
        teamId: event.teamId,
        playerId: event.playerId,
        type: event.type,
        minute: event.minute,
      })),
    };

    try {
      const response = await fetch("/api/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        duplicate?: boolean;
      };

      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not save the result.");
        return;
      }

      setMessage(data.duplicate ? "Already saved — no duplicate created." : "Saved. The page is updated.");
      router.refresh();
    } catch {
      await queueResult({
        submissionId,
        fixtureId: fixture.id,
        payload,
        queuedAt: Date.now(),
      });
      setQueued((await queuedResults()).length);
      setOnline(false);
      setMessage("Queued. It will sync automatically when the connection returns.");
    } finally {
      setSaving(false);
    }
  }

  const needsPenalties =
    isKnockout && status === "completed" && homeScore === awayScore;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <div className="space-y-5">
        <section className="overflow-hidden rounded-2xl border border-line bg-panel">
          <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">
              Match console
            </span>
            <div className="inline-flex rounded-full border border-line bg-ink p-0.5">
              <button
                type="button"
                onClick={() => setStatus("live")}
                className={`rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] ${
                  status === "live" ? "bg-amber text-ink" : "text-mute hover:text-bone"
                }`}
              >
                Live
              </button>
              <button
                type="button"
                onClick={() => setStatus("completed")}
                className={`rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] ${
                  status === "completed" ? "bg-lime text-ink" : "text-mute hover:text-bone"
                }`}
              >
                Full time
              </button>
            </div>
          </div>

          <div className="px-4 py-6 sm:px-6">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
              <div className="text-center sm:text-left">
                <p className="text-[9px] uppercase tracking-[0.16em] text-mute">Home</p>
                <p className="mt-1 font-display text-xl leading-tight tracking-wide text-bone sm:text-2xl">
                  {home.name}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="text-center">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Decrease home score"
                      onClick={() => setHomeScore((value) => Math.max(0, value - 1))}
                      className="grid h-9 w-9 place-items-center rounded-full border border-line text-mute hover:border-red/40 hover:text-red"
                    >
                      −
                    </button>
                    <span className="w-12 text-center font-display text-5xl leading-none text-bone">
                      {homeScore}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase home score"
                      onClick={() => setHomeScore((value) => Math.min(99, value + 1))}
                      className="grid h-9 w-9 place-items-center rounded-full border border-line text-mute hover:border-lime/40 hover:text-lime"
                    >
                      +
                    </button>
                  </div>
                </div>
                <span className="font-display text-3xl text-mute">–</span>
                <div className="text-center">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Decrease away score"
                      onClick={() => setAwayScore((value) => Math.max(0, value - 1))}
                      className="grid h-9 w-9 place-items-center rounded-full border border-line text-mute hover:border-red/40 hover:text-red"
                    >
                      −
                    </button>
                    <span className="w-12 text-center font-display text-5xl leading-none text-bone">
                      {awayScore}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase away score"
                      onClick={() => setAwayScore((value) => Math.min(99, value + 1))}
                      className="grid h-9 w-9 place-items-center rounded-full border border-line text-mute hover:border-lime/40 hover:text-lime"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="text-center sm:text-right">
                <p className="text-[9px] uppercase tracking-[0.16em] text-mute">Away</p>
                <p className="mt-1 font-display text-xl leading-tight tracking-wide text-bone sm:text-2xl">
                  {away.name}
                </p>
              </div>
            </div>

            {needsPenalties && (
              <div className="mt-6 rounded-xl border border-amber/30 bg-amber/5 p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber">
                  Knockout draw — penalties
                </p>
                <div className="mt-3 flex items-center gap-4">
                  <label className="flex items-center gap-2 text-sm text-bone">
                    {home.name}
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={penaltyHome}
                      onChange={(event) => setPenaltyHome(event.target.value)}
                      className="w-16 rounded-lg border border-line bg-ink px-2 py-1.5 text-center font-mono text-bone focus:border-lime"
                    />
                  </label>
                  <span className="text-mute">–</span>
                  <label className="flex items-center gap-2 text-sm text-bone">
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={penaltyAway}
                      onChange={(event) => setPenaltyAway(event.target.value)}
                      className="w-16 rounded-lg border border-line bg-ink px-2 py-1.5 text-center font-mono text-bone focus:border-lime"
                    />
                    {away.name}
                  </label>
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-4">
              <p className="text-[11px] text-mute">
                {status === "completed"
                  ? "Full time counts towards the table, bracket and predictions."
                  : "Live does not count towards the table yet."}
              </p>
              <button
                type="button"
                onClick={save}
                disabled={saving}
                className="rounded-full bg-lime px-6 py-3 text-xs font-bold uppercase tracking-[0.14em] text-ink hover:bg-lime-dim disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save result"}
              </button>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-panel">
          <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3">
            <h2 className="font-display text-2xl tracking-wide text-bone">Match events</h2>
            <span className="text-[10px] uppercase tracking-[0.12em] text-mute">
              {goalsTagged} goal{goalsTagged === 1 ? "" : "s"} tagged · score {homeScore}–{awayScore}
            </span>
          </div>

          <div className="divide-y divide-line/60">
            {events.length === 0 && (
              <p className="px-4 py-6 text-center text-sm text-mute">
                No events tagged. Add goals, assists and cards below.
              </p>
            )}
            {events.map((event) => (
              <div key={event.key} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${EVENT_DOT[event.type]}`} />
                  <span className="w-10 shrink-0 font-mono text-[10px] text-mute">
                    {event.minute !== null ? `${event.minute}'` : "—"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm text-bone">
                      {event.playerName ?? "Unknown player"}
                    </p>
                    <p className="text-[10px] uppercase tracking-[0.1em] text-mute">
                      {EVENT_LABEL[event.type]} · {event.teamId === home.id ? home.name : away.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeEvent(event.key)}
                  className="text-[10px] font-bold uppercase tracking-[0.1em] text-mute/50 hover:text-red"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div className="border-t border-line/70 bg-ink/30 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[9px] font-bold uppercase tracking-[0.14em] text-mute">
                  Event
                </label>
                <select
                  value={eventType}
                  onChange={(event) => setEventType(event.target.value as EventType)}
                  className="w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-sm text-bone focus:border-lime"
                >
                  <option value="goal">Goal</option>
                  <option value="assist">Assist</option>
                  <option value="yellow">Yellow card</option>
                  <option value="red">Red card</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-[9px] font-bold uppercase tracking-[0.14em] text-mute">
                  Team
                </label>
                <select
                  value={eventTeam}
                  onChange={(event) => {
                    setEventTeam(event.target.value);
                    setEventPlayer("");
                  }}
                  className="w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-sm text-bone focus:border-lime"
                >
                  <option value={home.id}>{home.name}</option>
                  <option value={away.id}>{away.name}</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-[9px] font-bold uppercase tracking-[0.14em] text-mute">
                  Player
                </label>
                <select
                  value={eventPlayer}
                  onChange={(event) => setEventPlayer(event.target.value)}
                  className="w-full rounded-lg border border-line bg-ink px-3 py-2.5 text-sm text-bone focus:border-lime"
                >
                  <option value="">Unknown</option>
                  {squadFor(eventTeam).map((player) => (
                    <option key={player.id} value={player.id}>
                      {player.jerseyNo ? `${player.jerseyNo}. ` : ""}
                      {player.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-[9px] font-bold uppercase tracking-[0.14em] text-mute">
                  Minute
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={eventMinute}
                    onChange={(event) => setEventMinute(event.target.value)}
                    className="w-24 rounded-lg border border-line bg-ink px-3 py-2.5 text-sm text-bone focus:border-lime"
                  />
                  <button
                    type="button"
                    onClick={addEvent}
                    className="flex-1 rounded-lg border border-lime/40 bg-lime/10 px-3 py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-lime hover:bg-lime/20"
                  >
                    Add event
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <aside className="space-y-4">
        {!online && (
          <div className="rounded-xl border border-amber/30 bg-amber/10 px-4 py-3 text-sm text-amber">
            You are offline. Saving will queue the result on this device and sync when
            the connection returns.
          </div>
        )}

        {queued > 0 && (
          <div className="rounded-xl border border-amber/30 bg-amber/10 px-4 py-3 text-sm text-amber">
            <p>
              {queued} result{queued === 1 ? "" : "s"} waiting to sync.
            </p>
            <button
              type="button"
              onClick={async () => {
                const summary = await flushQueue();
                setQueued(summary.remaining);
                if (summary.synced) {
                  setMessage(`${summary.synced} queued result${summary.synced === 1 ? "" : "s"} synced.`);
                  router.refresh();
                }
              }}
              className="mt-2 text-[10px] font-bold uppercase tracking-[0.12em] underline"
            >
              Sync now
            </button>
          </div>
        )}

        {message && (
          <div className="rounded-xl border border-lime/30 bg-lime/10 px-4 py-3 text-sm text-lime">
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-red/30 bg-red/10 px-4 py-3 text-sm text-red">
            {error}
          </div>
        )}

        <section className="rounded-xl border border-line bg-panel p-4">
          <h3 className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">Pitch-side rules</h3>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-mute">
            <li>One score entered here updates the table, bracket and predictions.</li>
            <li>Full time is the only status that counts. Live is a progress note.</li>
            <li>Every edit is attributed to you with a timestamp.</li>
            <li>If the connection drops, the result is queued and retried once.</li>
          </ul>
        </section>

        <section className="rounded-xl border border-line bg-panel p-4">
          <h3 className="text-[10px] font-bold uppercase tracking-[0.16em] text-mute">Top scorer tagging</h3>
          <p className="mt-2 text-xs leading-relaxed text-mute">
            Tag the scorer for each goal. That is what turns a result into a player
            record. Assists and cards are optional but make the page richer.
          </p>
        </section>
      </aside>
    </div>
  );
}

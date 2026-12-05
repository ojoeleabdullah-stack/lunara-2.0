const STYLES: Record<string, string> = {
  draft: "border-line bg-panel-2 text-mute",
  published: "border-lime/30 bg-lime/10 text-lime",
  live: "border-lime/50 bg-lime/15 text-lime",
  completed: "border-amber/30 bg-amber/10 text-amber",
  archived: "border-line bg-panel-2 text-mute",
  scheduled: "border-line bg-panel-2 text-mute",
  postponed: "border-amber/30 bg-amber/10 text-amber",
  abandoned: "border-red/30 bg-red/10 text-red",
  awarded: "border-amber/30 bg-amber/10 text-amber",
  bye: "border-line bg-panel-2 text-mute",
  win: "border-lime/30 bg-lime/10 text-lime",
  loss: "border-red/30 bg-red/10 text-red",
  draw: "border-line bg-panel-2 text-mute",
};

export function StatusBadge({
  status,
  children,
}: {
  status: string;
  children?: React.ReactNode;
}) {
  const style = STYLES[status] ?? STYLES.scheduled;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] ${style}`}
    >
      {status === "live" && (
        <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-lime" />
      )}
      {children ?? status}
    </span>
  );
}

export function FormBadge({ result }: { result: "W" | "D" | "L" }) {
  const map = { W: "win", D: "draw", L: "loss" } as const;
  return (
    <span
      className={`grid h-5 w-5 place-items-center rounded text-[10px] font-bold ${STYLES[map[result]]}`}
    >
      {result}
    </span>
  );
}

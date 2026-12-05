import Link from "next/link";

export function Brand({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5">
      <span className="relative grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full border border-lime/50 bg-lime/10">
        <span className="absolute inset-x-0 top-1/2 h-px bg-lime/25" />
        <span className="absolute inset-y-0 left-1/2 w-px bg-lime/25" />
        <span className="h-2.5 w-2.5 rounded-full bg-lime shadow-[0_0_18px_rgba(200,247,81,0.6)]" />
      </span>
      {!compact && (
        <span className="font-display text-[1.35rem] leading-none tracking-[0.14em] text-bone group-hover:text-lime">
          LUNARA
        </span>
      )}
    </Link>
  );
}

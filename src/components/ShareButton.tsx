"use client";

import { useState } from "react";

export function ShareButton({
  url,
  text,
  compact = false,
}: {
  url: string;
  text: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy this link", url);
    }
  }

  const wa = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={copy}
        className={`inline-flex items-center gap-2 rounded-full border border-line bg-panel px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-bone transition hover:border-lime/50 hover:text-lime ${compact ? "px-3 py-1.5" : ""}`}
      >
        <span aria-hidden>{copied ? "✓" : "↗"}</span>
        {copied ? "Copied" : "Copy link"}
      </button>
      <a
        href={wa}
        target="_blank"
        rel="noreferrer"
        className={`inline-flex items-center gap-2 rounded-full bg-lime px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-ink transition hover:bg-lime-dim ${compact ? "px-3 py-1.5" : ""}`}
      >
        <span aria-hidden>↗</span>
        WhatsApp
      </a>
    </div>
  );
}

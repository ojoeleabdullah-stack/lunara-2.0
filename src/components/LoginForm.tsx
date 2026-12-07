"use client";

import { useState } from "react";

export function LoginForm({ phoneOnly = false }: { phoneOnly?: boolean }) {
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function phoneSignIn(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, name, orgName }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not sign you in.");
        return;
      }
      window.location.href = data.redirect ?? "/app";
    } catch {
      setError("Network problem. Try again.");
    } finally {
      setLoading(false);
    }
  }

  async function requestCode(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not send a code.");
        return;
      }
      setDevCode(data.devCode ?? null);
      setStep("code");
    } catch {
      setError("Network problem. Try again.");
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code, name, orgName }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not sign you in.");
        return;
      }
      window.location.href = data.redirect ?? "/app";
    } catch {
      setError("Network problem. Try again.");
    } finally {
      setLoading(false);
    }
  }

  if (phoneOnly) {
    return (
      <div className="w-full">
        <form onSubmit={phoneSignIn} className="space-y-5">
          <div>
            <label
              htmlFor="phone"
              className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute"
            >
              Phone number
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="080 1234 5678"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className="w-full rounded-xl border border-line bg-panel px-4 py-3.5 text-lg tracking-wide text-bone outline-none placeholder:text-mute/50 focus:border-lime"
              required
            />
            <p className="mt-2 text-xs text-mute">
              Enter the number you use for this competition.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="name"
                className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute"
              >
                Your name
              </label>
              <input
                id="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Abdullah O."
                className="w-full rounded-xl border border-line bg-panel px-3.5 py-3 text-sm text-bone outline-none placeholder:text-mute/40 focus:border-lime"
              />
            </div>
            <div>
              <label
                htmlFor="org"
                className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute"
              >
                Organisation
              </label>
              <input
                id="org"
                value={orgName}
                onChange={(event) => setOrgName(event.target.value)}
                placeholder="Lekki Estate League"
                className="w-full rounded-xl border border-line bg-panel px-3.5 py-3 text-sm text-bone outline-none placeholder:text-mute/40 focus:border-lime"
              />
            </div>
          </div>
          <p className="text-xs text-mute">
            First time? Add your name and organisation. Returning organisers can leave
            these blank.
          </p>

          {error && (
            <p className="rounded-lg border border-red/30 bg-red/10 px-3 py-2 text-sm text-red">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-lime px-4 py-3.5 font-bold uppercase tracking-[0.14em] text-ink transition hover:bg-lime-dim disabled:opacity-60"
          >
            {loading ? "Opening…" : "Enter the console"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="w-full">
      {step === "phone" ? (
        <form onSubmit={requestCode} className="space-y-5">
          <div>
            <label htmlFor="phone" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
              Phone number
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="080 1234 5678"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className="w-full rounded-xl border border-line bg-panel px-4 py-3.5 text-lg tracking-wide text-bone outline-none placeholder:text-mute/50 focus:border-lime"
              required
            />
            <p className="mt-2 text-xs text-mute">
              We send a 6-digit code. No password to remember.
            </p>
          </div>

          {error && <p className="rounded-lg border border-red/30 bg-red/10 px-3 py-2 text-sm text-red">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-lime px-4 py-3.5 font-bold uppercase tracking-[0.14em] text-ink transition hover:bg-lime-dim disabled:opacity-60"
          >
            {loading ? "Sending…" : "Send code"}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyCode} className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-mute">Code sent to</p>
              <p className="text-lg font-semibold text-bone">{phone}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setStep("phone");
                setCode("");
                setDevCode(null);
                setError(null);
              }}
              className="text-xs font-semibold uppercase tracking-[0.12em] text-lime hover:underline"
            >
              Change
            </button>
          </div>

          {devCode && (
            <div className="rounded-xl border border-amber/40 bg-amber/10 px-3.5 py-3 text-sm text-amber">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em]">Development mode</p>
              <p className="mt-1">
                Your code is <span className="font-mono text-lg font-bold tracking-[0.2em]">{devCode}</span>
              </p>
            </div>
          )}

          <div>
            <label htmlFor="code" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
              6-digit code
            </label>
            <input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              className="w-full rounded-xl border border-line bg-panel px-4 py-3.5 text-center font-mono text-2xl tracking-[0.4em] text-bone outline-none placeholder:text-mute/30 focus:border-lime"
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="name" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                Your name
              </label>
              <input
                id="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Abdullah O."
                className="w-full rounded-xl border border-line bg-panel px-3.5 py-3 text-sm text-bone outline-none placeholder:text-mute/40 focus:border-lime"
              />
            </div>
            <div>
              <label htmlFor="org" className="mb-2 block text-xs font-bold uppercase tracking-[0.16em] text-mute">
                Organisation
              </label>
              <input
                id="org"
                value={orgName}
                onChange={(event) => setOrgName(event.target.value)}
                placeholder="Lekki Estate League"
                className="w-full rounded-xl border border-line bg-panel px-3.5 py-3 text-sm text-bone outline-none placeholder:text-mute/40 focus:border-lime"
              />
            </div>
          </div>
          <p className="text-xs text-mute">
            First time? Add your name and organisation. Returning organisers can leave these blank.
          </p>

          {error && <p className="rounded-lg border border-red/30 bg-red/10 px-3 py-2 text-sm text-red">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-lime px-4 py-3.5 font-bold uppercase tracking-[0.14em] text-ink transition hover:bg-lime-dim disabled:opacity-60"
          >
            {loading ? "Checking…" : "Enter the console"}
          </button>
        </form>
      )}
    </div>
  );
}

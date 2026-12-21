"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Copy, Home, RefreshCw } from "lucide-react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    console.error(error);
  }, [error]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${error.message}${error.digest ? `\n${error.digest}` : ""}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  };
  return (
    <main className="grid min-h-screen place-items-center bg-bg p-6 text-ink">
      <section className="w-full max-w-lg rounded-3xl border border-line bg-surface p-8 text-center shadow-[var(--shadow)]">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-danger/10 text-danger">
          <AlertTriangle className="h-7 w-7" />
        </span>
        <h1 className="mt-4 text-xl font-extrabold tracking-tight">Something went wrong on this screen</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">Your projects are saved. Try again, or go back to the dashboard and reopen the project.</p>
        <p className="mt-4 rounded-xl border border-line bg-surface-2 px-3 py-2 text-left font-mono text-xs text-ink-2">{error.message || "Unknown error"}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={reset} className="flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-bold text-accent-ink">
            <RefreshCw className="h-4 w-4" /> Try again
          </button>
          <Link href="/dashboard" className="flex h-10 items-center gap-2 rounded-lg border border-line px-4 text-sm font-semibold text-ink hover:border-line-strong">
            <Home className="h-4 w-4" /> Dashboard
          </Link>
          <button type="button" onClick={copy} className="flex h-10 items-center gap-2 rounded-lg border border-line px-4 text-sm font-semibold text-ink hover:border-line-strong">
            <Copy className="h-4 w-4" /> {copied ? "Copied" : "Copy details"}
          </button>
        </div>
      </section>
    </main>
  );
}

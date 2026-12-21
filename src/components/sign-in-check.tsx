"use client";

import { useState } from "react";
import { Activity, Check, ChevronDown, Copy, Minus, X } from "lucide-react";
import { cn, storageAvailable } from "@/lib/client";

interface Line {
  ok: boolean | null;
  label: string;
  detail: string;
}

/**
 * Explains, in the visitor's own browser, whether sign-in can work here.
 * Previews differ a lot: some block cookies, some block browser storage, some
 * remove request headers. Instead of failing silently, the sign-in page can show
 * exactly which channel works and what to do about it.
 */
export function SignInCheck() {
  const [lines, setLines] = useState<Line[] | null>(null);
  const [summary, setSummary] = useState<{ ok: boolean; text: string } | null>(null);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);

  const run = async () => {
    setRunning(true);
    setLines(null);
    setSummary(null);
    const out: Line[] = [];
    let server = false;
    try {
      const r = await fetch("/api/health", { cache: "no-store" });
      server = r.ok && !!((await r.json().catch(() => ({}))) as { ok?: boolean }).ok;
    } catch {
      server = false;
    }
    out.push({ ok: server, label: "Connection to Montage", detail: server ? "The server answers from this browser" : "The server did not answer" });
    if (!server) {
      setLines(out);
      setSummary({ ok: false, text: "Montage cannot be reached from this browser right now. Reload the page, or open it again from the dashboard." });
      setRunning(false);
      return;
    }
    let a = { authorization: false, custom: false };
    let b = { cookie: false, query: false, custom: false };
    try {
      a = (await (await fetch("/api/auth/probe", { cache: "no-store", headers: { Authorization: "Bearer probe", "X-Montage-Session": "probe" } })).json()) as typeof a;
    } catch {
      /* leave as false */
    }
    try {
      b = (await (await fetch("/api/auth/probe?mt=probe", { cache: "no-store" })).json()) as typeof b;
    } catch {
      /* leave as false */
    }
    const storage = storageAvailable();
    const standard = a.authorization;
    const backup = a.custom || b.custom;
    const query = b.query || b.custom;
    out.push({ ok: b.cookie, label: "Cookies", detail: b.cookie ? "Kept by this browser" : "Blocked in this browser or preview" });
    out.push({ ok: storage, label: "Browser storage", detail: storage ? "Available" : "Blocked in this embedded preview" });
    out.push({ ok: standard, label: "Sign-in header (standard)", detail: standard ? "Passes through" : "Removed between browser and server" });
    out.push({ ok: backup, label: "Sign-in header (backup)", detail: backup ? "Passes through" : "Removed between browser and server" });
    out.push({ ok: query, label: "Sign-in link parameter", detail: query ? "Passes through" : "Removed between browser and server" });
    const recognised = standard || backup || query || b.cookie;
    const persists = b.cookie || storage;
    out.push({ ok: recognised, label: "Recognising you after sign-in", detail: recognised ? "At least one channel works" : "No channel reaches the server" });
    out.push({ ok: persists ? true : null, label: "Staying signed in after a reload", detail: persists ? "Supported" : "Not possible here; you would sign in again after a reload" });
    setLines(out);
    if (recognised && persists) setSummary({ ok: true, text: "Everything needed for sign-in works in this browser." });
    else if (recognised) setSummary({ ok: true, text: "You can sign in and work normally. This preview blocks cookies and browser storage, so you will be asked to sign in again after a reload. Opening Montage in its own tab avoids that." });
    else setSummary({ ok: false, text: "This preview removes every way the app has of recognising a signed-in visit. Open Montage in its own tab, or copy this report and send it to support." });
    setRunning(false);
  };

  const copy = async () => {
    const text = ["Montage sign-in check", ...(lines ?? []).map((l) => `${l.ok === null ? "-" : l.ok ? "OK" : "FAIL"}  ${l.label}: ${l.detail}`), summary?.text ?? ""].join("\n");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="mt-6 overflow-hidden rounded-xl border border-line bg-surface-2/60" aria-label="Sign-in connection check">
      <button type="button" onClick={() => (lines ? setLines(null) : void run())} disabled={running} aria-expanded={!!lines} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-ink-2 transition hover:bg-surface-2 hover:text-ink disabled:opacity-70">
        <span className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-accent" />
          Trouble signing in? Check this browser and preview
        </span>
        {running ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-accent" /> : <ChevronDown className={cn("h-4 w-4 transition-transform", lines && "rotate-180")} />}
      </button>
      {lines && summary && (
        <div className="border-t border-line px-4 py-3">
          <p className={cn("text-sm font-semibold leading-relaxed", summary.ok ? "text-success" : "text-danger")}>{summary.text}</p>
          <ul className="mt-3 space-y-1.5">
            {lines.map((l) => (
              <li key={l.label} className="flex items-start gap-2 text-[13px]">
                {l.ok === null ? <Minus className="mt-0.5 h-4 w-4 shrink-0 text-muted" /> : l.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-danger" />}
                <span className="text-ink">
                  {l.label}
                  <span className="text-muted"> — {l.detail}</span>
                </span>
              </li>
            ))}
          </ul>
          <button type="button" onClick={copy} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink hover:border-line-strong">
            <Copy className="h-3.5 w-3.5" /> {copied ? "Copied" : "Copy report"}
          </button>
        </div>
      )}
    </section>
  );
}

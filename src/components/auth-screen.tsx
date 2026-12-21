"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Captions, Scissors, Sparkles, Wand2 } from "lucide-react";
import { api, errorMessage, getToken, setToken } from "@/lib/client";
import { Button, Field, Input } from "@/components/ui";
import { Brand } from "@/components/shell";
import { SignInCheck } from "@/components/sign-in-check";

const FEATURES = [
  { icon: Scissors, title: "Auto-cut silence, filler words and retakes", text: "Pauses, “um”s and repeated takes are removed in seconds." },
  { icon: Captions, title: "Captions in English, Tamil, Hindi and more", text: "Animated, styled subtitles transcribed with Whisper." },
  { icon: Wand2, title: "Edit with a prompt", text: "“Fast-paced with bold captions and lo-fi music” becomes a real edit." },
];

const REASONS: Record<string, { title: string; text: string }> = {
  session: { title: "You were signed out", text: "The browser did not keep the previous session. Sign in again — Montage now also stays signed in when cookies are blocked." },
  offline: { title: "Couldn’t confirm your session", text: "The server could not be reached. Check the connection and sign in again." },
};

export function AuthScreen({ mode, next, reason }: { mode: "login" | "signup"; next?: string; reason?: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"form" | "demo" | null>(null);
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => {
    try {
      setEmbedded(window.self !== window.top);
    } catch {
      setEmbedded(true);
    }
    // Already holding a session token (e.g. cookies blocked): go straight in.
    if (!getToken()) return;
    api<{ user: { id: string } | null }>("/api/auth/me")
      .then((r) => {
        if (r.user) router.replace(next && next.startsWith("/") ? next : "/dashboard");
        else setToken(null);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e: FormEvent, demo = false) => {
    e.preventDefault();
    setError("");
    setBusy(demo ? "demo" : "form");
    const payload = demo
      ? { email: "demo@montage.app", password: "demo123" }
      : mode === "signup"
        ? { name, email, password }
        : { email, password };
    try {
      const res = await api<{ token: string }>(`/api/auth/${mode === "signup" ? "register" : "login"}`, { json: payload });
      // Keep the session without relying on cookies (they are often blocked inside embedded previews).
      setToken(res.token);
      // Prove that the very next request is recognised. If this browser or preview
      // removes every sign-in channel, say so here instead of bouncing back silently.
      const me = await api<{ user: { id: string } | null }>("/api/auth/me");
      if (!me.user) throw new Error("The server accepted the sign-in, but could not recognise the next request from this browser. Open the connection check below.");
      router.push(next && next.startsWith("/") ? next : "/dashboard");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(null);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden border-r border-line bg-surface p-12 lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -left-24 top-1/3 h-[420px] w-[420px] rounded-full bg-accent/15 blur-[120px]" />
        <Brand />
        <div className="relative max-w-lg">
          <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent-soft px-3 py-1 text-xs font-bold text-accent">
            <Sparkles className="h-3.5 w-3.5" /> Automated video editor
          </span>
          <h1 className="text-[clamp(2rem,3.2vw,3rem)] font-extrabold leading-[1.08] tracking-tight text-ink">
            Premiere-level edits, <span className="text-accent">without the Premiere.</span>
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-muted">
            Upload a recording, choose a style or type what you want, and Montage builds the edit: cuts, captions, zooms, music and export presets.
          </p>
          <ul className="mt-8 space-y-4">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-accent">
                  <f.icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-bold text-ink">{f.title}</p>
                  <p className="text-[13px] text-muted">{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-8 rounded-xl border border-line bg-bg p-3">
            <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-muted">
              <span>EDIT DECISION LIST · v3</span>
              <span className="font-mono text-accent">00:42.10</span>
            </div>
            <div className="flex h-9 gap-1">
              {[18, 12, 26, 9, 22, 14, 7, 24].map((w, i) => (
                <div key={i} className="rounded-sm bg-surface-3" style={{ width: `${w}%`, background: i % 3 === 1 ? "var(--accent-soft)" : undefined, borderLeft: i ? "2px dashed var(--accent)" : undefined }} />
              ))}
            </div>
            <div className="mt-2 flex h-3 gap-1">
              {[30, 10, 22, 18, 24].map((w, i) => (
                <div key={i} className="rounded-sm bg-info/25" style={{ width: `${w}%` }} />
              ))}
            </div>
          </div>
        </div>
        <p className="relative text-xs text-muted">Trusted by 12,000+ creators, teachers and small businesses.</p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md animate-rise">
          <div className="mb-8 lg:hidden">
            <Brand />
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">{mode === "login" ? "Welcome back" : "Create your account"}</h2>
          <p className="mt-1 text-sm text-muted">{mode === "login" ? "Sign in to keep editing where you left off." : "Start with 3 free auto-edits. No credit card."}</p>

          {reason && REASONS[reason] && (
            <div className="mt-5 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm" role="alert">
              <p className="font-bold text-warning">{REASONS[reason].title}</p>
              <p className="mt-0.5 leading-relaxed text-ink-2">{REASONS[reason].text}</p>
            </div>
          )}
          {embedded && (
            <div className="mt-5 flex items-center gap-3 rounded-xl border border-info/40 bg-info/10 px-4 py-3 text-sm">
              <p className="min-w-0 flex-1 leading-relaxed text-ink-2">
                This preview is embedded in another page. If sign-in does not stick here, open Montage in its own tab.
              </p>
              <button type="button" onClick={() => window.open(window.location.href, "_blank", "noopener")} className="shrink-0 rounded-lg bg-surface px-3 py-2 text-xs font-bold text-ink">
                Open in new tab
              </button>
            </div>
          )}
          {mode === "login" && (
            <button
              type="button"
              onClick={(e) => submit(e, true)}
              disabled={!!busy}
              className="mt-6 flex w-full items-center justify-between rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-left transition hover:border-accent disabled:opacity-60"
            >
              <span>
                <span className="block text-sm font-bold text-accent">Use the demo account</span>
                <span className="block text-xs text-ink-2">demo@montage.app · 8 seeded projects with finished edits</span>
              </span>
              <ArrowRight className="h-4 w-4 text-accent" />
            </button>
          )}

          <form onSubmit={(e) => submit(e)} className="mt-6 space-y-4">
            {mode === "signup" && (
              <Field label="Your name">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Aarav Menon" autoComplete="name" required />
              </Field>
            )}
            <Field label="Email">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@studio.com" autoComplete="email" required />
            </Field>
            <Field label="Password">
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === "login" ? "demo123" : "At least 6 characters"} autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={6} />
            </Field>
            {error && (
              <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm font-medium text-danger" role="alert">
                {error}
              </p>
            )}
            <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy === "form"}>
              {mode === "login" ? "Sign in" : "Create account"}
            </Button>
          </form>

          <SignInCheck />
          <p className="mt-4 text-center text-sm text-muted">
            {mode === "login" ? (
              <>
                New to Montage?{" "}
                <Link href="/signup" className="font-semibold text-accent hover:underline">
                  Create an account
                </Link>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <Link href="/login" className="font-semibold text-accent hover:underline">
                  Sign in
                </Link>
              </>
            )}
          </p>
        </div>
      </section>
    </div>
  );
}

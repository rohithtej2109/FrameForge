import Link from "next/link";
import { Compass, Home } from "lucide-react";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-bg p-6 text-ink">
      <section className="w-full max-w-lg rounded-3xl border border-line bg-surface p-8 text-center shadow-[var(--shadow)]">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
          <Compass className="h-7 w-7" />
        </span>
        <h1 className="mt-4 text-xl font-extrabold tracking-tight">This page could not be found</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">The link may be old, or the project may have been deleted.</p>
        <Link href="/dashboard" className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-bold text-accent-ink">
          <Home className="h-4 w-4" /> Back to your studio
        </Link>
      </section>
    </main>
  );
}

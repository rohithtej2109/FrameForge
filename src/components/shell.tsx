"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Clapperboard, LayoutDashboard, Layers, Library, LogOut, Menu, Plus, Settings, X, type LucideIcon } from "lucide-react";
import { api, cn, setToken } from "@/lib/client";
import { Avatar, Button, IconButton, ThemeToggle, useToast } from "./ui";
import type { PublicUser } from "@/lib/types";

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/library", label: "Asset library", icon: Library },
  { href: "/batch", label: "Batch processing", icon: Layers },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Brand({ compact }: { compact?: boolean }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 focus-visible:outline-none">
      <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden>
        <rect x="2" y="5" width="19" height="22" rx="5" fill="var(--accent)" />
        <rect x="23" y="5" width="7" height="22" rx="3.5" fill="var(--accent)" opacity="0.4" />
        <path d="M11.5 5v22" stroke="var(--bg)" strokeWidth="2.2" strokeDasharray="3 3" strokeLinecap="round" />
      </svg>
      <span className={cn("font-bold tracking-tight text-ink", compact ? "text-base" : "text-lg")}>Montage</span>
    </Link>
  );
}

function NavList({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Main">
      <Link
        href="/projects/new"
        onClick={onNavigate}
        className="mb-3 flex h-11 items-center justify-center gap-2 rounded-xl bg-accent text-sm font-bold text-accent-ink shadow-[0_8px_24px_-8px_rgba(255,138,61,0.7)] transition hover:brightness-110 active:scale-[0.98]"
      >
        <Plus className="h-4 w-4" /> New project
      </Link>
      {NAV.map((item) => {
        const active = pathname === item.href || pathname.startsWith(item.href + "/");
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors",
              active ? "bg-accent-soft text-accent" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
            )}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function UserCard({ user }: { user: PublicUser }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const signOut = async () => {
    setBusy(true);
    try {
      await api("/api/auth/me", { method: "POST" });
      setToken(null);
      router.push("/login");
      router.refresh();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : "Could not sign out", "error");
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
      <Avatar name={user.name} color={user.avatarColor} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
        <p className="truncate text-xs text-muted">{user.plan} plan</p>
      </div>
      <IconButton label="Sign out" tipPos="top" onClick={signOut} disabled={busy}>
        <LogOut />
      </IconButton>
    </div>
  );
}

export function Shell({ user: initialUser, children }: { user: PublicUser | null; children: ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<PublicUser | null>(initialUser);
  useEffect(() => {
    if (initialUser) setUser(initialUser); // e.g. after the profile name changes
  }, [initialUser]);
  useEffect(() => {
    // Cookies were not sent (blocked or first token-only visit): resolve the user with the stored token.
    if (initialUser) return;
    let alive = true;
    api<{ user: PublicUser | null }>("/api/auth/me")
      .then((r) => {
        if (alive) setUser(r.user);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [initialUser]);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.title = "Montage · Automated video editor";
  }, [pathname]);

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-line bg-surface p-4 lg:flex">
        <div className="px-2 pb-5 pt-1">
          <Brand />
        </div>
        <NavList pathname={pathname} />
        <div className="mt-auto flex flex-col gap-3">
          <div className="rounded-xl border border-line bg-surface-2 p-3 text-xs leading-relaxed text-muted">
            <p className="mb-1 flex items-center gap-1.5 font-semibold text-ink">
              <Clapperboard className="h-3.5 w-3.5 text-accent" /> Every edit is an EDL
            </p>
            Automations and manual edits share one JSON timeline, so nothing is ever locked in.
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">Theme</span>
            <ThemeToggle />
          </div>
          {user && <UserCard user={user} />}
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60 animate-fade" onClick={() => setOpen(false)} />
          <aside className="absolute left-0 top-0 flex h-full w-[270px] flex-col border-r border-line bg-surface p-4 animate-modal">
            <div className="flex items-center justify-between px-2 pb-5 pt-1">
              <Brand />
              <IconButton label="Close menu" onClick={() => setOpen(false)}>
                <X />
              </IconButton>
            </div>
            <NavList pathname={pathname} onNavigate={() => setOpen(false)} />
            <div className="mt-auto flex flex-col gap-3">
              {user && <UserCard user={user} />}
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-bg/85 px-4 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2">
            <IconButton label="Open menu" onClick={() => setOpen(true)}>
              <Menu />
            </IconButton>
            <Brand compact />
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/projects/new" className="flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-[13px] font-bold text-accent-ink">
              <Plus className="h-4 w-4" /> New
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

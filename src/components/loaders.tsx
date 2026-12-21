"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, RefreshCw } from "lucide-react";
import { api, errorMessage, setToken } from "@/lib/client";
import { Button } from "@/components/ui";
import { Dashboard, type ActivityItem } from "@/components/dashboard";
import { LibraryClient } from "@/components/library-client";
import { BatchClient } from "@/components/batch-client";
import { SettingsClient } from "@/components/settings-client";
import { NewProject, type SampleClip } from "@/components/new-project";
import { Editor } from "@/components/editor/editor";
import type { LibraryData } from "@/lib/editor-types";
import type { ProjectDetail } from "@/lib/project-dto";
import type { PublicUser } from "@/lib/types";

/* ---------------- shared loading pieces ---------------- */

export function PageLoader({ label = "Loading your studio", full = false }: { label?: string; full?: boolean }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-4 ${full ? "h-[calc(100vh-6rem)]" : "h-[60vh]"}`} role="status" aria-live="polite">
      <span className="h-10 w-10 animate-spin rounded-full border-2 border-line border-t-accent" />
      <p className="text-sm font-medium text-muted">{label}…</p>
    </div>
  );
}

type LoadState<T> = { data: T } | { error: string } | null;

/** Fetches data after mount (so the session token is available) with loading, error and retry states. */
function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<LoadState<T>>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setState(null);
    load().then(
      (data) => {
        if (alive) setState({ data });
      },
      (e) => {
        if (alive) setState({ error: errorMessage(e) });
      },
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt]);
  return { state, retry: () => setAttempt((a) => a + 1) };
}

function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="mx-auto mt-10 max-w-md rounded-2xl border border-danger/30 bg-danger/5 p-6 text-center">
      <AlertTriangle className="mx-auto h-8 w-8 text-danger" />
      <h2 className="mt-3 text-base font-bold text-ink">Couldn’t load this page</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">{message}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button onClick={retry}>
          <RefreshCw /> Try again
        </Button>
        <Link href="/dashboard" className="flex h-10 items-center gap-2 rounded-lg border border-line px-4 text-sm font-semibold text-ink hover:border-line-strong">
          <ArrowLeft /> Dashboard
        </Link>
      </div>
    </div>
  );
}

/* ---------------- session guard ---------------- */

/**
 * The server layout already knows the user when cookies work. If it doesn't
 * (cookies blocked in an embedded preview), the stored session token is checked
 * here before any page is shown.
 */
export function AuthGuard({ authenticated, children }: { authenticated: boolean; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ok, setOk] = useState(authenticated);
  useEffect(() => {
    if (authenticated) return;
    let alive = true;
    api<{ user: { id: string } | null }>("/api/auth/me")
      .then((r) => {
        if (!alive) return;
        if (r.user) setOk(true);
        else {
          setToken(null);
          router.replace(`/login?reason=session&next=${encodeURIComponent(pathname)}`);
        }
      })
      .catch(() => {
        if (alive) router.replace(`/login?reason=offline&next=${encodeURIComponent(pathname)}`);
      });
    return () => {
      alive = false;
    };
  }, [authenticated, pathname, router]);
  if (!ok) return <PageLoader label="Checking your session" full />;
  return <>{children}</>;
}

/* ---------------- page loaders ---------------- */

type DashboardProps = Parameters<typeof Dashboard>[0];

export function DashboardLoader() {
  const { state, retry } = useLoad(() => api<DashboardProps & { activity: ActivityItem[] }>("/api/dashboard"), []);
  if (!state) return <PageLoader />;
  if ("error" in state) return <LoadError message={state.error} retry={retry} />;
  return <Dashboard userName={state.data.userName} projects={state.data.projects} activity={state.data.activity} stats={state.data.stats} />;
}

type LibraryPayload = LibraryData & { assets: { id: string; name: string; type: string; url: string; sizeBytes: number; duration: number; createdAt?: string; tags: string[] }[] };

export function LibraryLoader() {
  const { state, retry } = useLoad(() => api<LibraryPayload>("/api/library"), []);
  if (!state) return <PageLoader label="Loading your library" />;
  if ("error" in state) return <LoadError message={state.error} retry={retry} />;
  const d = state.data;
  return <LibraryClient music={d.music} broll={d.broll} templates={d.templates} assets={d.assets.map((a) => ({ ...a, createdAt: a.createdAt ?? new Date().toISOString() }))} />;
}

type BatchProps = Parameters<typeof BatchClient>[0];

export function BatchLoader() {
  const { state, retry } = useLoad(() => api<BatchProps>("/api/batch"), []);
  if (!state) return <PageLoader label="Loading batch tools" />;
  if ("error" in state) return <LoadError message={state.error} retry={retry} />;
  return <BatchClient projects={state.data.projects} history={state.data.history} presets={state.data.presets} templates={state.data.templates} />;
}

export function SettingsLoader() {
  const { state, retry } = useLoad(() => api<{ user: PublicUser | null }>("/api/auth/me"), []);
  if (!state || !("error" in state) && !state.data.user) return <PageLoader label="Loading your profile" />;
  if ("error" in state) return <LoadError message={state.error} retry={retry} />;
  return <SettingsClient user={state.data.user as PublicUser} />;
}

export function NewProjectLoader({ template }: { template?: string }) {
  const { state, retry } = useLoad(
    () => Promise.all([api<LibraryPayload>("/api/library"), api<{ user: PublicUser | null }>("/api/auth/me")]),
    [],
  );
  if (!state) return <PageLoader />;
  if ("error" in state) return <LoadError message={state.error} retry={retry} />;
  const [lib, me] = state.data;
  const samples: SampleClip[] = lib.assets.map((a) => ({
    id: a.id,
    name: a.name,
    url: a.url,
    poster: `/img/${a.name.startsWith("Vertical") ? "p-vertical" : a.name.startsWith("Classroom") ? "p-lecture" : a.name.startsWith("Podcast") ? "p-podcast" : a.name.startsWith("Cafe") ? "p-cafe" : a.name.startsWith("Lifestyle") ? "p-lifestyle" : "p-vlog"}.jpg`,
    duration: a.duration,
  }));
  const prefs = me.user?.preferences ?? {};
  const defaultTemplate = template && lib.templates.some((t) => t.id === template) ? template : (prefs.defaultTemplate ?? "vlog");
  return (
    <NewProject
      samples={samples}
      templates={lib.templates.map((t) => ({ id: t.id, name: t.name, description: t.description, accent: t.accent, aspect: t.aspect }))}
      languages={lib.languages}
      music={lib.music}
      broll={lib.broll}
      defaultAspect={prefs.defaultAspect ?? "16:9"}
      defaultTemplate={defaultTemplate}
    />
  );
}

export function EditorLoader({ id }: { id: string }) {
  const { state, retry } = useLoad(() => Promise.all([api<{ project: ProjectDetail }>(`/api/projects/${id}`), api<LibraryData>("/api/library")]), [id]);
  if (!state) return <PageLoader label="Opening the editor" full />;
  if ("error" in state) return <LoadError message={state.error} retry={retry} />;
  const [detail, lib] = state.data;
  return <Editor initial={detail.project} library={lib} />;
}


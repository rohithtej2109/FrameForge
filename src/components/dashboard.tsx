"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Clock, Clapperboard, Download, Film, Languages, MoreHorizontal, Plus, Search, Sparkles, Star, Trash2, Upload, Wand2, X, type LucideIcon } from "lucide-react";
import { api, cn, relTime, shortDur, errorMessage } from "@/lib/client";
import { Badge, Button, Card, EmptyState, IconButton, Progress, useToast, Segmented } from "@/components/ui";
import type { ProjectSummary } from "@/lib/project-dto";
import type { JobView } from "@/lib/types";
import type { Aspect } from "@/lib/types";

export interface ActivityItem extends JobView {
  projectTitle: string;
}

type Filter = "all" | "ready" | "processing" | "drafts" | "starred";

const JOB_ICON: Record<string, LucideIcon> = { analysis: Wand2, render: Download, batch: Film, dub: Languages };
const JOB_LABEL: Record<string, string> = { analysis: "Auto edit", render: "Export", batch: "Batch", dub: "Voice-over" };

function ratio(aspect: string): number {
  return aspect === "9:16" ? 9 / 16 : aspect === "1:1" ? 1 : aspect === "4:5" ? 4 / 5 : 16 / 9;
}

function ProjectCard({ p, onStar, onDelete, onOpen }: { p: ProjectSummary; onStar: (p: ProjectSummary) => void; onDelete: (p: ProjectSummary) => void; onOpen: (id: string) => void }) {
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const status =
    p.status === "ready" ? { label: "Ready", tone: "success" as const } : p.status === "failed" ? { label: "Needs attention", tone: "danger" as const } : p.status === "draft" ? { label: "Draft", tone: "neutral" as const } : { label: "Processing", tone: "accent" as const };
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow)]">
      <Link href={`/projects/${p.id}`} className="relative block aspect-video overflow-hidden bg-surface-2" onClick={() => onOpen(p.id)}>
        <img src={p.poster || "/img/p-vlog.jpg"} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" loading="lazy" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/20" />
        {p.aspect !== "16:9" && (
          <div className="pointer-events-none absolute inset-y-[6%] left-1/2 -translate-x-1/2 rounded-sm border-2 border-white/60 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" style={{ aspectRatio: String(ratio(p.aspect)), height: p.aspect === "9:16" ? "88%" : "70%" }} />
        )}
        <div className="absolute left-3 top-3 flex gap-1.5">
          <Badge tone={status.tone} className="bg-surface/80 backdrop-blur">
            {status.label}
          </Badge>
          {p.language !== "en" && <Badge className="bg-surface/80 uppercase backdrop-blur">{p.language}</Badge>}
        </div>
        <span className="absolute bottom-2.5 right-3 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[11px] text-white">{shortDur(p.duration)}</span>
        {p.job && (
          <div className="scan absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/65 p-5 text-center">
            <Sparkles className="h-6 w-6 text-accent" />
            <p className="text-sm font-semibold text-white">{p.job.stage}</p>
            <Progress value={p.job.progress} className="max-w-[220px]" />
            <span className="font-mono text-xs text-white/80">{p.job.progress}%</span>
          </div>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <Link href={`/projects/${p.id}`} className="line-clamp-2 text-[15px] font-bold leading-snug text-ink hover:text-accent">
          {p.title}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="capitalize font-semibold text-ink-2">{p.template}</span>
          <span className="font-mono">{p.aspect}</span>
          {p.stats ? (
            <span className="text-success">−{shortDur(Math.round(p.stats.removedSilence))} silence · {p.clips} clips</span>
          ) : (
            <span>Not edited yet</span>
          )}
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
          <span className="text-xs text-muted">{relTime(p.updatedAt)}</span>
          <div className="flex items-center gap-0.5">
            <IconButton label={p.isStarred ? "Unstar" : "Star"} tipPos="top" onClick={() => onStar(p)} className={p.isStarred ? "text-warning" : undefined}>
              <Star className={p.isStarred ? "fill-current" : ""} />
            </IconButton>
            <div className="relative">
              <IconButton label="Project options" tipPos="top" onClick={() => setMenu((m) => !m)}>
                <MoreHorizontal />
              </IconButton>
              {menu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => (setMenu(false), setConfirm(false))} />
                  <div className="absolute right-0 top-10 z-20 w-48 rounded-xl border border-line bg-surface p-1.5 shadow-2xl animate-modal">
                    <Link href={`/projects/${p.id}`} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink hover:bg-surface-2" onClick={() => setMenu(false)}>
                      <Clapperboard /> Open editor
                    </Link>
                    <button
                      type="button"
                      onClick={() => (confirm ? onDelete(p) : setConfirm(true))}
                      className={cn("flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm", confirm ? "bg-danger/15 font-semibold text-danger" : "text-danger hover:bg-surface-2")}
                    >
                      <Trash2 /> {confirm ? "Click again to delete" : "Delete project"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export function Dashboard({ userName, projects: initial, activity, stats }: { userName: string; projects: ProjectSummary[]; activity: ActivityItem[]; stats: { projects: number; ready: number; processing: number; exports: number; savedSeconds: number } }) {
  const router = useRouter();
  const toast = useToast();
  const [projects, setProjects] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const removed = useRef(new Set<string>());
  const hasActive = projects.some((p) => p.job || p.status === "analyzing" || p.status === "rendering");

  useEffect(() => {
    if (!hasActive) return;
    let cancelled = false;
    const t = window.setInterval(async () => {
      try {
        const res = await api<{ projects: ProjectSummary[] }>("/api/projects");
        if (!cancelled) {
          setProjects(res.projects.filter((p) => !removed.current.has(p.id)));
          if (!res.projects.some((p) => p.job || p.status === "analyzing" || p.status === "rendering")) router.refresh();
        }
      } catch {
        /* keep polling */
      }
    }, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [hasActive, router]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (filter === "starred" && !p.isStarred) return false;
      if (filter === "processing" && !(p.job || p.status === "analyzing" || p.status === "rendering")) return false;
      if ((filter === "ready" || filter === "drafts") && p.status !== (filter === "drafts" ? "draft" : filter)) return false;
      if (q && !`${p.title} ${p.template} ${p.tags.join(" ")}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [projects, filter, query]);

  const toggleStar = async (p: ProjectSummary) => {
    setProjects((list) => list.map((x) => (x.id === p.id ? { ...x, isStarred: !x.isStarred } : x)));
    try {
      await api(`/api/projects/${p.id}`, { method: "PATCH", json: { isStarred: !p.isStarred } });
    } catch (e) {
      setProjects((list) => list.map((x) => (x.id === p.id ? { ...x, isStarred: p.isStarred } : x)));
      toast.push(errorMessage(e), "error");
    }
  };

  const removeProject = async (p: ProjectSummary) => {
    removed.current.add(p.id);
    setProjects((list) => list.filter((x) => x.id !== p.id));
    try {
      await api(`/api/projects/${p.id}`, { method: "DELETE" });
      toast.push(`Deleted “${p.title}”`);
    } catch (e) {
      removed.current.delete(p.id);
      setProjects((list) => [...list, p].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
      toast.push(errorMessage(e), "error");
    }
  };

  const [greeting, setGreeting] = useState("Hello");
  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");
  }, []);
  const filters: { value: Filter; label: string; count?: number }[] = [
    { value: "all", label: "All", count: projects.length },
    { value: "ready", label: "Ready", count: stats.ready },
    { value: "processing", label: "Processing", count: stats.processing },
    { value: "drafts", label: "Drafts", count: projects.filter((p) => p.status === "draft").length },
    { value: "starred", label: "Starred" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted">{greeting},</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">{userName.split(" ")[0]}’s studio</h1>
        </div>
        <Link href="/projects/new" className="flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-bold text-accent-ink shadow-[0_8px_24px_-8px_rgba(255,138,61,0.7)] transition hover:brightness-110 active:scale-[0.98]">
          <Plus className="h-4 w-4" /> New project
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Projects", value: String(stats.projects), sub: `${stats.ready} ready to export`, icon: Film },
          { label: "Time cut for you", value: shortDur(Math.round(stats.savedSeconds)), sub: "silence, fillers and retakes", icon: Clock },
          { label: "Exports this month", value: String(stats.exports), sub: "MP4 · H.264", icon: Download },
          { label: "Processing now", value: String(stats.processing), sub: stats.processing ? "AI tasks running" : "Everything is up to date", icon: Sparkles, accent: stats.processing > 0 },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{s.label}</p>
              <s.icon className={cn("h-4 w-4", s.accent ? "text-accent" : "text-muted")} />
            </div>
            <p className={cn("mt-2 text-2xl font-extrabold tabular tracking-tight", s.accent ? "text-accent" : "text-ink")}>{s.value}</p>
            <p className="text-xs text-muted">{s.sub}</p>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {filters.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setFilter(f.value)}
                  className={cn(
                    "flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition",
                    filter === f.value ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:border-line-strong hover:text-ink",
                  )}
                >
                  {f.label}
                  {f.count !== undefined && <span className={cn("rounded-full px-1.5 text-[11px]", filter === f.value ? "bg-accent text-accent-ink" : "bg-surface-3")}>{f.count}</span>}
                </button>
              ))}
            </div>
            <label className="relative block w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search projects, styles, tags"
                className="h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-9 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
              />
              {query && (
                <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink">
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>
          </div>

          {projects.length === 0 ? (
            <EmptyState
              icon={<Upload />}
              title="Drop in your first video"
              description="Upload a recording, pick a style or describe the edit in plain words. Montage handles the cuts, captions and export settings."
              action={
                <Link href="/projects/new" className="flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-bold text-accent-ink">
                  <Plus className="h-4 w-4" /> Start a project
                </Link>
              }
            />
          ) : visible.length === 0 ? (
            <EmptyState icon={<Search />} title="No projects match" description="Try a different filter or search term." action={<Button onClick={() => (setFilter("all"), setQuery(""))}>Clear filters</Button>} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {visible.map((p) => (
                <ProjectCard key={p.id} p={p} onStar={toggleStar} onDelete={removeProject} onOpen={() => undefined} />
              ))}
            </div>
          )}
        </section>

        <aside className="min-w-0 space-y-4">
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Activity</h2>
              <Link href="/batch" className="text-xs font-semibold text-accent hover:underline">
                Batch
              </Link>
            </div>
            {activity.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">AI tasks will show up here.</p>
            ) : (
              <ul className="divide-y divide-line">
                {activity.map((j) => {
                  const Icon = JOB_ICON[j.type] ?? Sparkles;
                  const done = j.status === "completed";
                  return (
                    <li key={j.id} className="flex gap-3 py-3">
                      <span className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", done ? "bg-success/10 text-success" : j.status === "failed" ? "bg-danger/10 text-danger" : "bg-accent-soft text-accent")}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-ink">
                          {JOB_LABEL[j.type] ?? j.type} <span className="font-normal text-muted">· {j.projectTitle}</span>
                        </p>
                        {done ? (
                          <p className="text-xs text-muted">Completed {relTime(j.completedAt ?? j.createdAt)}</p>
                        ) : (
                          <div className="mt-1 flex items-center gap-2">
                            <Progress value={j.progress} className="h-1" />
                            <span className="font-mono text-[11px] text-accent">{j.progress}%</span>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card className="p-4">
            <p className="text-sm font-bold text-ink">Quick tips</p>
            <ul className="mt-2 space-y-2 text-[13px] leading-relaxed text-muted">
              <li>Press <kbd className="rounded border border-line bg-surface-2 px-1 font-mono text-[11px]">/</kbd> in the editor to talk to the AI with a prompt.</li>
              <li>Delete a sentence in the transcript and the clip is cut instantly.</li>
              <li>Switch to 9:16 to let speaker tracking keep you framed for Reels.</li>
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  );
}

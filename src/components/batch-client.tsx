"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, Film, Layers, Loader2, Play, Sparkles, TriangleAlert } from "lucide-react";
import { api, cn, errorMessage, relTime, shortDur } from "@/lib/client";
import { Badge, Button, Card, EmptyState, Progress, Select, useToast } from "@/components/ui";
import type { JobView } from "@/lib/editor-types";
import type { ProjectSummary } from "@/lib/project-dto";

export function BatchClient({ projects, history: initialHistory, presets, templates }: { projects: ProjectSummary[]; history: { id: string; status: string; progress: number; stage: string; startedAt: string; count: number; preset: string }[]; presets: { id: string; name: string; aspect: string; hint: string }[]; templates: { id: string; name: string; accent: string }[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preset, setPreset] = useState("instagram-reel");
  const [template, setTemplate] = useState("");
  const [job, setJob] = useState<JobView | null>(null);
  const [history, setHistory] = useState(initialHistory);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const eligible = projects.filter((p) => p.status !== "analyzing" && p.status !== "rendering" && !p.job);

  useEffect(() => {
    if (!job || job.status !== "running") return;
    const t = window.setInterval(async () => {
      try {
        const res = await api<{ jobs: JobView[] }>(`/api/jobs?ids=${job.id}`);
        const j = res.jobs[0];
        if (j) {
          setJob(j);
          if (j.status !== "running") {
            toast.push(`Batch finished · ${String((j.result as { count?: number })?.count ?? 0)} projects updated`);
            setHistory((h) => [{ id: j.id, status: j.status, progress: j.progress, stage: j.stage, startedAt: j.startedAt, count: selected.size, preset }, ...h]);
          }
        }
      } catch {
        /* retry */
      }
    }, 1500);
    return () => window.clearInterval(t);
  }, [job, selected.size, preset, toast]);

  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  const run = async () => {
    setBusy(true);
    try {
      const res = await api<{ job: { id: string } }>("/api/jobs", { json: { projectIds: Array.from(selected), preset, template } });
      setJob({ id: res.job.id, type: "batch", status: "running", progress: 0, stage: "Starting…", steps: [], projectId: null, result: null, error: null, createdAt: new Date().toISOString(), startedAt: new Date().toISOString(), completedAt: null });
      toast.push(`Batch started on ${selected.size} project${selected.size === 1 ? "" : "s"}`);
    } catch (e) {
      toast.push(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const running = job && job.status === "running";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">Batch processing</h1>
        <p className="text-sm text-muted">Apply one style template and export preset to many projects at once. Each project gets a new EDL version, so you can undo.</p>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-ink">Choose projects</h2>
            <div className="flex gap-2 text-xs">
              <button type="button" className="text-accent hover:underline" onClick={() => setSelected(new Set(eligible.map((p) => p.id)))}>
                Select all
              </button>
              <button type="button" className="text-muted hover:text-ink" onClick={() => setSelected(new Set())}>
                Clear
              </button>
            </div>
          </div>
          {eligible.length === 0 ? (
            <EmptyState icon={<Film />} title="No projects ready for batch" description="Projects finish processing before they can be batch-edited." action={<Link href="/projects/new" className="flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-bold text-accent-ink">New project</Link>} />
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {eligible.map((p) => {
                const on = selected.has(p.id);
                return (
                  <button key={p.id} type="button" onClick={() => toggle(p.id)} className={cn("flex items-center gap-3 rounded-xl border p-2.5 text-left transition", on ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-line-strong")}>
                    <img src={p.poster || "/img/p-vlog.jpg"} alt="" className="h-14 w-24 shrink-0 rounded-lg object-cover" />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[13px] font-semibold text-ink">{p.title}</span>
                      <span className="block text-[11px] text-muted">
                        {p.template} · {p.aspect} · {shortDur(Math.round(p.duration))}
                      </span>
                    </span>
                    <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md border", on ? "border-accent bg-accent text-accent-ink" : "border-line-strong")}>{on && <Check className="h-4 w-4" />}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
        <Card className="h-fit space-y-4 p-5">
          <h2 className="text-sm font-bold text-ink">Settings</h2>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold text-ink">Export preset</span>
            <Select value={preset} onChange={(e) => setPreset(e.target.value)}>
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.aspect}
                </option>
              ))}
            </Select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold text-ink">Style template</span>
            <Select value={template} onChange={(e) => setTemplate(e.target.value)}>
              <option value="">Keep each project's own style</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </label>
          {running && job ? (
            <div className="rounded-xl border border-accent/40 bg-accent-soft/50 p-3">
              <p className="flex items-center gap-2 text-sm font-bold text-ink">
                <Loader2 className="h-4 w-4 animate-spin text-accent" /> {job.stage}
              </p>
              <Progress value={job.progress} className="mt-2" />
              <p className="mt-1 font-mono text-xs text-accent">{job.progress}%</p>
            </div>
          ) : (
            <Button variant="primary" className="w-full" disabled={!selected.size || busy} onClick={run}>
              <Layers /> Run batch on {selected.size || ""} project{selected.size === 1 ? "" : "s"}
            </Button>
          )}
          <p className="text-xs text-muted">Batch jobs run in the background. You can leave this page.</p>
        </Card>
      </div>
      <section>
        <h2 className="mb-3 text-sm font-bold text-ink">Recent batch jobs</h2>
        {history.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">No batch jobs yet.</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
            {history.map((h) => (
              <li key={h.id} className="flex items-center gap-3 px-4 py-3">
                {h.status === "completed" ? <CheckCircle2 className="h-5 w-5 text-success" /> : h.status === "failed" ? <TriangleAlert className="h-5 w-5 text-danger" /> : <Loader2 className="h-5 w-5 animate-spin text-accent" />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink capitalize">
                    {h.preset.replace(/-/g, " ")} · {h.count} project{h.count === 1 ? "" : "s"}
                  </p>
                  <p className="text-xs text-muted">{relTime(h.startedAt)}</p>
                </div>
                <Badge tone={h.status === "completed" ? "success" : h.status === "failed" ? "danger" : "accent"} className="capitalize">
                  {h.status}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

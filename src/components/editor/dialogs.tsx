"use client";

import { useEffect, useState, type RefObject } from "react";
import { Check, Download, Film, History, Loader2, Monitor, RefreshCw, Smartphone, Sparkles, Trash2, TriangleAlert, Wand2, Pause, Play } from "lucide-react";
import { cn, bytes, downloadWithAuth, relTime, shortDur, withToken } from "@/lib/client";
import { Badge, Button, IconButton, Modal, Progress } from "@/components/ui";
import type { Edl, ExportPreset, JobView } from "@/lib/editor-types";
import type { PlayerHandle } from "./player";
import type { ExportSummary } from "@/lib/project-dto";

/* ---------------- analysis progress ---------------- */

export function ProgressOverlay({ job, title, subtitle }: { job: JobView | null; title: string; subtitle?: string }) {
  const steps = job?.steps ?? [];
  return (
    <div className="flex h-full w-full flex-col items-center justify-center rounded-xl border border-line bg-surface p-6 text-center">
      <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <Wand2 className="h-8 w-8" />
        <span className="absolute inset-0 animate-ping rounded-2xl bg-accent/10" />
      </span>
      <h2 className="mt-4 text-lg font-bold text-ink">{title}</h2>
      <p className="mt-1 max-w-sm text-sm text-muted">{subtitle}</p>
      <div className="mt-6 w-full max-w-sm">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="truncate font-semibold text-accent">{job?.stage || "Queued"}</span>
          <span className="font-mono tabular text-ink-2">{job?.progress ?? 0}%</span>
        </div>
        <Progress value={job?.progress ?? 0} />
      </div>
      <ol className="mt-6 w-full max-w-sm space-y-1.5 text-left">
        {steps.map((s) => (
          <li key={s.key} className={cn("flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px]", s.state === "running" ? "bg-accent-soft text-ink" : s.state === "done" ? "text-ink-2" : "text-muted")}>
            {s.state === "done" ? <Check className="h-4 w-4 text-success" /> : s.state === "running" ? <Loader2 className="h-4 w-4 animate-spin text-accent" /> : <span className="h-4 w-4 rounded-full border border-line-strong" />}
            <span className={s.state === "running" ? "font-semibold" : ""}>{s.label}</span>
          </li>
        ))}
      </ol>
      <p className="mt-5 text-xs text-muted">You can keep this tab open — progress is saved on the server.</p>
    </div>
  );
}

/* ---------------- version history ---------------- */

const SOURCE_ICON: Record<string, typeof Wand2> = { automation: Wand2, manual: Film, prompt: Sparkles, transcript: History, template: Wand2, restore: RefreshCw, batch: Film };

export function HistoryDialog({ open, onClose, versions, historyIndex, onRestore }: { open: boolean; onClose: () => void; versions: { id: string; label: string; source: string; createdAt: string; duration: number; clips: number; captions: number }[]; historyIndex: number; onRestore: (id: string) => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Version history" subtitle="Every automation and manual edit is saved as a version of the same edit decision list." width="max-w-lg">
      {versions.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">No versions yet.</p>
      ) : (
        <ol className="relative space-y-2 before:absolute before:bottom-3 before:left-[15px] before:top-3 before:w-px before:bg-line">
          {[...versions].reverse().map((v, ri) => {
            const idx = versions.length - 1 - ri;
            const Icon = SOURCE_ICON[v.source] ?? Film;
            const current = idx === historyIndex;
            const redoable = idx > historyIndex;
            return (
              <li key={v.id} className="relative flex items-center gap-3">
                <span className={cn("relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border", current ? "border-accent bg-accent text-accent-ink" : redoable ? "border-line-strong bg-surface text-muted" : "border-line bg-surface-2 text-ink-2")}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <button type="button" onClick={() => onRestore(v.id)} disabled={current} className={cn("flex min-w-0 flex-1 items-center gap-3 rounded-xl border px-3 py-2 text-left transition disabled:cursor-default", current ? "border-accent bg-accent-soft" : "border-line bg-surface-2/60 hover:border-line-strong")}>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-[13px] font-semibold", current ? "text-accent" : "text-ink")}>{v.label}</span>
                    <span className="block text-[11px] text-muted">
                      {relTime(v.createdAt)} · {shortDur(Math.round(v.duration))} · {v.clips} clips · {v.captions} captions
                    </span>
                  </span>
                  {current ? <Badge tone="accent">Current</Badge> : redoable ? <Badge>Redo</Badge> : <Badge tone="neutral">Restore</Badge>}
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </Modal>
  );
}

/* ---------------- export ---------------- */

function ExportRow({ e, title, onDelete }: { e: ExportSummary; title: string; onDelete: () => void }) {
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const tone = e.status === "completed" ? "success" : e.status === "failed" ? "danger" : "accent";
  const label = e.status === "rendering" ? "Rendering" : e.status === "failed" ? "Failed" : e.hasVideo ? "Video ready" : "Edit package";
  return (
    <>
      <li className="flex flex-wrap items-center gap-3 px-3 py-2.5">
        <Film className="h-4 w-4 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-ink capitalize">
            {e.preset.replace(/-/g, " ")}
            <span className="font-normal text-muted">
              {" "}
              · {e.resolution}
              {e.status === "completed" && e.sizeBytes > 0 ? ` · ${bytes(e.sizeBytes)}` : ""}
            </span>
          </p>
          {e.status === "rendering" && (
            <div className="mt-1.5 flex items-center gap-2">
              <Progress value={e.progress} className="h-1 max-w-[240px]" />
              <span className="font-mono text-[11px] tabular text-accent">{e.progress}%</span>
            </div>
          )}
          {e.status === "failed" && <p className="mt-1 text-[11px] leading-snug text-danger">{e.error}</p>}
          {e.status === "completed" && <p className="text-[11px] text-muted">{relTime(e.createdAt)}</p>}
        </div>
        <Badge tone={tone}>{label}</Badge>
        {e.hasVideo && (
          <Button
            size="sm"
            variant="primary"
            onClick={async () => {
              try {
                await downloadWithAuth(e.url ?? "", e.fileName);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Download failed");
              }
            }}
          >
            <Download /> Video
          </Button>
        )}
        {e.status === "completed" && (
          <button
            type="button"
            onClick={() =>
              downloadWithAuth(`/api/exports/${e.id}`, `${title.replace(/[^\w]+/g, "-").toLowerCase()}-${e.preset}.edl.json`).catch((err) =>
                setError(err instanceof Error ? err.message : "Download failed"),
              )
            }
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-2.5 text-xs font-semibold text-ink hover:border-line-strong"
            title={e.hasVideo ? "Download the edit decision list (JSON)" : "No video was rendered for this export. Download the edit decision list (JSON)."}
          >
            <Download className="h-3.5 w-3.5" /> {e.hasVideo ? "EDL" : "Edit package"}
          </button>
        )}
        {e.hasVideo && (
          <IconButton label={preview ? "Hide preview" : "Preview video"} onClick={() => setPreview((v) => !v)}>
            {preview ? <Pause /> : <Play />}
          </IconButton>
        )}
        <IconButton label="Delete export" onClick={onDelete}>
          <Trash2 />
        </IconButton>
      </li>
      {preview && e.hasVideo && (
        <li className="bg-black px-3 py-3">
          <video key={e.id} controls preload="metadata" src={withToken(e.url ?? "")} className="mx-auto max-h-64 w-auto max-w-full rounded-lg" />
        </li>
      )}
      {error && <li className="px-3 py-2 text-xs text-danger">{error}</li>}
    </>
  );
}

export function ExportDialog({
  open,
  onClose,
  projectId,
  title,
  edl,
  presets,
  exports,
  job,
  playerRef,
  onStarted,
  onRefresh,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  title: string;
  edl: Edl | null;
  presets: ExportPreset[];
  exports: ExportSummary[];
  job: JobView | null;
  playerRef: RefObject<PlayerHandle | null>;
  onStarted: (job: JobView) => void;
  onRefresh: () => Promise<void>;
}) {
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [webm, setWebm] = useState<{ progress: number; url?: string; name?: string } | null>(null);
  // A video may still be rendering on the server: keep the list current while this dialog is open.
  const rendering = exports.some((e) => e.status === "rendering");
  useEffect(() => {
    if (!open || !rendering) return;
    const timer = window.setInterval(() => {
      void onRefresh().catch(() => undefined);
    }, 2500);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, rendering]);
  const renderJob = job && job.type === "render" && job.status === "running" ? job : null;
  useEffect(() => {
    if (open) setError("");
  }, [open]);
  useEffect(() => {
    if (!renderJob && starting) setStarting(null);
  }, [renderJob, starting]);

  const start = async (preset: ExportPreset) => {
    setStarting(preset.id);
    setError("");
    try {
      const res = await fetch(`/api/projects/${projectId}/export`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preset: preset.id }) });
      const data = (await res.json()) as { job?: JobView; message?: string };
      if (!res.ok) throw new Error(data.message || "Export failed");
      onStarted(data.job as JobView);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed");
      setStarting(null);
    }
  };

  const quickExport = async () => {
    if (!playerRef.current) return;
    setWebm({ progress: 0 });
    try {
      const r = await playerRef.current.exportWebm((p) => setWebm({ progress: p }));
      if (!r) throw new Error("Your browser does not support in-browser recording.");
      setWebm({ progress: 100, url: URL.createObjectURL(r.blob), name: `${title.replace(/[^\w]+/g, "-").toLowerCase()}-preview.webm` });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Quick export failed");
      setWebm(null);
    }
  };

  useEffect(() => {
    if (webm?.url) return () => URL.revokeObjectURL(webm.url ?? "");
    return undefined;
  }, [webm?.url]);

  const removeExport = async (id: string) => {
    await fetch(`/api/exports/${id}`, { method: "DELETE" });
    await onRefresh();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Export"
      subtitle={edl ? `${shortDur(Math.round(edl.duration))} · ${edl.clips.length} clips · ${edl.captions.length} captions · ${edl.aspect}` : "Nothing to export yet"}
      width="max-w-3xl"
    >
      {renderJob && (
        <div className="mb-5 rounded-xl border border-accent/40 bg-accent-soft/50 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-ink">
            <Loader2 className="h-4 w-4 animate-spin text-accent" /> Rendering on the server · {renderJob.stage}
          </p>
          <Progress value={renderJob.progress} className="mt-3" />
          <p className="mt-1 font-mono text-xs text-accent">{renderJob.progress}%</p>
        </div>
      )}
      {webm && (
        <div className="mb-5 rounded-xl border border-line bg-surface-2 p-4">
          <p className="text-sm font-bold text-ink">{webm.url ? "Browser render complete" : "Recording the preview in your browser…"}</p>
          <p className="text-xs text-muted">Real-time capture of the proxy with captions burned in (WebM).</p>
          {webm.url ? (
            <a href={webm.url} download={webm.name} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-bold text-accent-ink">
              <Download className="h-4 w-4" /> Download {webm.name}
            </a>
          ) : (
            <Progress value={webm.progress} className="mt-3" />
          )}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {presets.map((p) => {
          const tooLong = edl ? p.maxSeconds && edl.duration > p.maxSeconds : false;
          const Icon = p.aspect === "9:16" ? Smartphone : Monitor;
          return (
            <button key={p.id} type="button" disabled={!!starting || !!renderJob || !edl || !!tooLong} onClick={() => start(p)} className={cn("group flex items-start gap-3 rounded-xl border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-50", tooLong ? "border-line" : "border-line bg-surface-2/60 hover:border-accent")}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-accent">
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">{p.name}</span>
                <span className="block text-xs text-muted">
                  {p.platform} · {p.dims} · {p.hint}
                </span>
                {tooLong && (
                  <span className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-warning">
                    <TriangleAlert className="h-3 w-3" /> Over {p.maxSeconds}s. Enable Highlight cut first.
                  </span>
                )}
              </span>
              {starting === p.id ? <Loader2 className="h-4 w-4 animate-spin text-accent" /> : <Film className="h-4 w-4 text-muted group-hover:text-accent" />}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface-2/60 p-3.5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink">Quick export in your browser</p>
          <p className="text-xs text-muted">Server exports above render a real MP4 with cuts, framing, colour, captions and music. This alternative plays the edit once in your browser and records it (WebM).</p>
        </div>
        <Button onClick={quickExport} disabled={!edl || !!webm} loading={!!webm && !webm.url}>
          Quick export
        </Button>
      </div>
      {error && <p className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      <div className="mt-6">
        <h3 className="mb-2 text-sm font-bold text-ink">Previous exports</h3>
        {exports.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">No exports yet. Pick a preset above.</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {exports
              .slice()
              .reverse()
              .map((e) => (
                <ExportRow key={e.id} e={e} title={title} onDelete={() => void removeExport(e.id)} />
              ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

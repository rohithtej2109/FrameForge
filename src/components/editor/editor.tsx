"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft, Check, Download, History, Image as ImageIcon, Languages, Loader2, Palette, Music2, Redo2, Save, Sparkles, Type, Undo2, Wand2, X, type LucideIcon } from "lucide-react";
import { api, cn, errorMessage } from "@/lib/client";
import { Badge, Button, IconButton, Kbd, Progress, Segmented, Select, Textarea, useToast } from "@/components/ui";
import { applyPatch, buildEdl, clipOffsets, deleteClip, pacingMaxPause, parsePrompt, sourceToTl, splitClipAt, templateEdl, trimClip, addBrollAt } from "@/lib/pipeline";
import type { Analysis, Aspect, Edl, Sentence } from "@/lib/types";
import type { ProjectDetail } from "@/lib/project-dto";
import type { JobView } from "@/lib/types";
import type { LibraryData, PanelKey, RebuildPatch } from "@/lib/editor-types";
import { Player, type PlayerHandle } from "./player";
import { Timeline } from "./timeline";
import { AutomationPanel, BrollPanel, DubPanel, MusicPanel, StylePanel, Storyboard, TranscriptPanel } from "./panels";
import { ExportDialog, HistoryDialog, ProgressOverlay } from "./dialogs";

const PANELS: { key: PanelKey; label: string; icon: LucideIcon }[] = [
  { key: "auto", label: "Automate", icon: Wand2 },
  { key: "transcript", label: "Transcript", icon: Type },
  { key: "style", label: "Style", icon: Palette },
  { key: "music", label: "Music", icon: Music2 },
  { key: "broll", label: "B-roll", icon: ImageIcon },
  { key: "dub", label: "Voice", icon: Languages },
];

export function Editor({ initial, library }: { initial: ProjectDetail; library: LibraryData }) {
  const toast = useToast();
  const playerRef = useRef<PlayerHandle>(null);
  const [project, setProject] = useState<ProjectDetail>(initial);
  const [job, setJob] = useState(initial.job);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<"simple" | "pro">(initial.mode === "pro" ? "pro" : "simple");
  const [panel, setPanel] = useState<PanelKey>(initial.mode === "pro" ? "transcript" : "auto");
  const [zoom, setZoom] = useState(60);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [notes, setNotes] = useState<string[]>([]);
  const [showExport, setShowExport] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [titleDraft, setTitleDraft] = useState(initial.title);
  const [promptBusy, setPromptBusy] = useState(false);
  const [tips, setTips] = useState(false);
  useEffect(() => {
    try {
      setTips(window.localStorage.getItem("montage_tips") !== "off");
    } catch {
      setTips(true);
    }
  }, []);
  const [starting, setStarting] = useState(false);
  const [draftTemplate, setDraftTemplate] = useState(initial.template);
  const [draftLanguage, setDraftLanguage] = useState(initial.language);
  const [draftPrompt, setDraftPrompt] = useState(initial.prompt);
  const transcriptTimer = useRef<number | null>(null);
  const edl = project.edl;
  const aspect = (edl?.aspect ?? (initial.aspect as Aspect)) as Aspect;

  const analysis = useMemo(() => {
    if (!initial.analysis) return null;
    const bpm = initial.analysis.bpm || 100;
    const beats = Array.from({ length: Math.ceil((initial.analysis.duration * bpm) / 60) + 1 }, (_, i) => (i * 60) / bpm);
    return { ...initial.analysis, beats, sentences: project.transcript } as unknown as Analysis;
  }, [initial.analysis, project.transcript]);

  /* ---------- polling for running AI tasks ---------- */
  const needsPoll = !!job || project.status === "analyzing" || project.status === "rendering";
  useEffect(() => {
    if (!needsPoll) return;
    let alive = true;
    const tick = async () => {
      try {
        const res = await api<{ jobs: JobView[] }>("/api/jobs?active=1");
        const mine = res.jobs.find((j) => j.projectId === project.id) ?? null;
        if (!alive) return;
        if (!mine || mine.status !== "running") {
          // Load the finished result first and only then drop the progress banner, so a
          // finished export is already in the list at the moment the banner disappears.
          const d = await api<{ project: ProjectDetail }>(`/api/projects/${project.id}`);
          if (!alive) return;
          setProject(d.project);
          setJob(null);
        } else {
          setJob(mine);
        }
      } catch {
        /* retry next tick */
      }
    };
    void tick();
    const t = window.setInterval(tick, 1500);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [needsPoll, project.id]);

  useEffect(() => {
    if (edl && time > edl.duration) setTime(edl.duration);
  }, [edl, time]);

  /* ---------- persistence ---------- */
  const saveSeq = useRef(0);
  const beginSave = useCallback(() => {
    saveSeq.current += 1;
    setSaveState("saving");
  }, []);
  const flashSaved = useCallback(() => {
    // A confirmation may only be cleared by its own save, never by a timer left
    // over from an earlier one (which could wipe "Saved" the instant it appeared).
    const seq = saveSeq.current;
    setSaveState("saved");
    window.setTimeout(() => {
      if (saveSeq.current === seq) setSaveState("idle");
    }, 1200);
  }, []);
  const reconcile = (res: { edl: Edl; historyIndex: number; versions: ProjectDetail["versions"] }) => setProject((p) => ({ ...p, edl: res.edl, historyIndex: res.historyIndex, versions: res.versions }));

  const persistEdl = useCallback(
    async (next: Edl, label: string, body: Record<string, unknown>) => {
      const prev = project;
      setProject((p) => ({ ...p, edl: next }));
      beginSave();
      try {
        const res = await api<{ edl: Edl; historyIndex: number; versions: ProjectDetail["versions"] }>(`/api/projects/${prev.id}/edl`, { method: "PATCH", json: body });
        reconcile(res);
        flashSaved();
      } catch (e) {
        setProject(prev);
        setSaveState("error");
        toast.push(errorMessage(e), "error");
      }
    },
    [project, toast],
  );

  const rebuild = useCallback(
    (patch: RebuildPatch, label: string) => {
      if (!edl || !analysis || !project.transcript) return;
      const features = { ...edl.features, ...(patch.features ?? {}) };
      if (features.reel) features.tracking = true;
      const settings = { ...edl.settings, ...(patch.settings ?? {}) };
      if (patch.settings?.pacing && patch.settings.maxPauseMs === undefined) settings.maxPauseMs = pacingMaxPause(settings.pacing);
      let music = edl.music.id ? edl.music : null;
      if (patch.music !== undefined) {
        const m = patch.music ? library.music.find((x) => x.id === patch.music) : null;
        music = m ? { id: m.id, title: m.title, mood: m.mood, bpm: m.bpm, volume: edl.music.volume || 0.35, duck: true } : null;
      }
      if (music && patch.musicVolume !== undefined) music = { ...music, volume: patch.musicVolume };
      if (music && patch.musicDuck !== undefined) music = { ...music, duck: patch.musicDuck };
      const background = { ...edl.background, ...(patch.background ?? {}) };
      if (background.remove && background.replacement === "none") background.replacement = "blur";
      const next = buildEdl({
        analysis,
        sentences: project.transcript,
        features,
        settings,
        aspect: patch.aspect ?? (features.reel ? "9:16" : edl.aspect),
        captionStyle: { ...edl.captionStyle, ...(patch.captionStyle ?? {}) },
        look: patch.look ?? edl.color.look,
        music,
        audio: { ...edl.audio, ...(patch.audio ?? {}) },
        background,
        notes: edl.notes,
        version: edl.version + 1,
      });
      void persistEdl(next, label, { rebuild: patch });
    },
    [edl, analysis, project.transcript, library.music, persistEdl],
  );

  const applyTemplate = (id: string) => {
    if (!edl || !analysis || !project.transcript) return;
    const next = templateEdl({ analysis, sentences: project.transcript, templateId: id, aspect: edl.aspect, version: edl.version + 1 });
    void persistEdl(next, `Template · ${library.templates.find((t) => t.id === id)?.name ?? id}`, { edl: next, label: `Template · ${library.templates.find((t) => t.id === id)?.name ?? id}` });
    void api(`/api/projects/${project.id}`, { method: "PATCH", json: { template: id } }).catch(() => undefined);
    setDraftTemplate(id);
  };

  const editTranscript = (sentences: Sentence[]) => {
    if (!edl || !analysis) return;
    const next = buildEdl({ analysis, sentences, features: edl.features, settings: edl.settings, aspect: edl.aspect, captionStyle: edl.captionStyle, look: edl.color.look, music: edl.music.id ? edl.music : null, audio: edl.audio, background: edl.background, notes: edl.notes, version: edl.version + 1 });
    setProject((p) => ({ ...p, transcript: sentences, edl: next }));
    beginSave();
    if (transcriptTimer.current) window.clearTimeout(transcriptTimer.current);
    const id = project.id;
    transcriptTimer.current = window.setTimeout(async () => {
      try {
        const res = await api<{ edl: Edl; historyIndex: number; versions: ProjectDetail["versions"] }>(`/api/projects/${id}/transcript`, { method: "PATCH", json: { sentences } });
        reconcile(res);
        flashSaved();
      } catch (e) {
        setSaveState("error");
        toast.push(errorMessage(e), "error");
      }
    }, 700);
  };

  const runPrompt = async (prompt: string) => {
    if (!edl || !analysis || !project.transcript) return;
    const patch = parsePrompt(prompt);
    const next = applyPatch({ edl, analysis, sentences: project.transcript, patch });
    setNotes(patch.notes);
    setProject((p) => ({ ...p, edl: next, prompt }));
    setPromptBusy(true);
    try {
      const res = await api<{ edl: Edl; notes: string[]; historyIndex: number; versions: ProjectDetail["versions"] }>(`/api/projects/${project.id}/prompt`, { json: { prompt } });
      reconcile(res);
      setNotes(res.notes);
      toast.push(`Prompt applied · ${res.notes.length} change${res.notes.length === 1 ? "" : "s"}`);
    } catch (e) {
      setProject((p) => ({ ...p, edl }));
      toast.push(errorMessage(e), "error");
    } finally {
      setPromptBusy(false);
    }
  };

  const onTrim = (id: string, s: number, e: number) => {
    if (!edl) return;
    const next = trimClip(edl, id, s, e);
    if (next) void persistEdl(next, "Manual trim", { edl: next, label: "Manual trim" });
  };
  const onSplit = () => {
    if (!edl) return;
    const next = splitClipAt(edl, time);
    if (next) void persistEdl(next, "Split clip", { edl: next, label: "Split clip" });
    else toast.push("Move the playhead inside a clip to split it.", "info");
  };
  const onDeleteClip = () => {
    if (!edl || !selectedId) return;
    const next = deleteClip(edl, selectedId);
    if (next) void persistEdl(next, "Deleted clip", { edl: next, label: "Deleted clip" });
    setSelectedId(null);
  };
  const onAddBroll = (asset: { id: string; title: string; url: string }) => {
    if (!edl) return;
    const next = addBrollAt(edl, time, { id: "x", at: time, duration: 2.5, assetId: asset.id, title: asset.title, url: asset.url, srcAt: 0 }, 2.5);
    void persistEdl(next, `B-roll · ${asset.title}`, { edl: next, label: `B-roll · ${asset.title}` });
    toast.push("B-roll placed at the playhead");
  };
  const onRemoveBroll = (id: string) => {
    if (!edl) return;
    const next = { ...edl, broll: edl.broll.filter((b) => b.id !== id), version: edl.version + 1 };
    void persistEdl(next, "B-roll removed", { edl: next, label: "B-roll removed" });
  };

  const history = async (action: "undo" | "redo" | string) => {
    try {
      const res = await api<{ edl: Edl; historyIndex: number; label: string; versions: ProjectDetail["versions"] }>(`/api/projects/${project.id}/history`, { json: action.startsWith("v:") ? { versionId: action.slice(2) } : { action } });
      reconcile(res);
      setSelectedId(null);
      toast.push(`${action === "redo" ? "Redone" : "Restored"} · ${res.label}`);
    } catch (e) {
      toast.push(errorMessage(e), "info");
    }
  };

  const changeMode = (m: "simple" | "pro") => {
    setMode(m);
    setPanel(m === "pro" && panel === "auto" ? "transcript" : panel);
    void api(`/api/projects/${project.id}`, { method: "PATCH", json: { mode: m } }).catch(() => undefined);
  };

  const saveTitle = async () => {
    const t = titleDraft.trim();
    if (!t || t === project.title) {
      setTitleDraft(project.title);
      return;
    }
    setProject((p) => ({ ...p, title: t }));
    try {
      await api(`/api/projects/${project.id}`, { method: "PATCH", json: { title: t } });
    } catch (e) {
      toast.push(errorMessage(e), "error");
    }
  };

  const startDub = async (language: string, voice: string) => {
    try {
      const res = await api<{ job: JobView }>(`/api/projects/${project.id}/dub`, { json: { language, voice } });
      setJob(res.job);
    } catch (e) {
      toast.push(errorMessage(e), "error");
    }
  };

  const startAnalysis = async () => {
    setStarting(true);
    try {
      const res = await api<{ job: JobView }>(`/api/projects/${project.id}/analyze`, { json: { template: draftTemplate, language: draftLanguage, prompt: draftPrompt } });
      setJob(res.job);
      setProject((p) => ({ ...p, status: "analyzing" }));
    } catch (e) {
      toast.push(errorMessage(e), "error");
    } finally {
      setStarting(false);
    }
  };

  /* ---------- keyboard shortcuts ---------- */
  const handlers = useRef({ onSplit, onDeleteClip, history, setPlaying, setTime, setMuted, setSelectedId, setPanel, toast });
  handlers.current = { onSplit, onDeleteClip, history, setPlaying, setTime, setMuted, setSelectedId, setPanel, toast };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) {
        if (e.key === "Escape") t.blur();
        return;
      }
      const h = handlers.current;
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (e.code === "Space") {
        e.preventDefault();
        h.setPlaying((p) => !p);
      } else if (mod && k === "z") {
        e.preventDefault();
        void h.history(e.shiftKey ? "redo" : "undo");
      } else if (mod && k === "y") {
        e.preventDefault();
        void h.history("redo");
      } else if (mod && k === "s") {
        e.preventDefault();
        h.toast.push("Everything is saved automatically", "info");
      } else if (k === "s") {
        e.preventDefault();
        h.onSplit();
      } else if (k === "/" ) {
        e.preventDefault();
        h.setPanel("auto");
      } else if ((e.key === "Backspace" || e.key === "Delete") && selectedId) {
        e.preventDefault();
        h.onDeleteClip();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const step = e.shiftKey ? 1 : 1 / 30;
        h.setTime((t) => Math.max(0, Math.min(edl?.duration ?? 0, t + (e.key === "ArrowLeft" ? -step : step))));
      } else if (k === "m") h.setMuted((m) => !m);
      else if (e.key === "Escape") h.setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, edl]);

  const canUndo = project.historyIndex > 0;
  const canRedo = project.historyIndex < project.versions.length - 1;
  const analyzing = !!job && job.type === "analysis" && job.status === "running";
  const dubbing = !!job && job.type === "dub" && job.status === "running";

  const panelContent: ReactNode = !edl ? (
    <div className="space-y-4 overflow-y-auto p-4">
      <div>
        <p className="text-[13px] font-bold text-ink">Start with a style</p>
        <p className="text-[11px] text-muted">Montage will transcribe, detect silences, scenes and faces, then build the edit.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {library.templates.map((t) => (
          <button key={t.id} type="button" onClick={() => setDraftTemplate(t.id)} className={cn("rounded-xl border p-2.5 text-left transition", draftTemplate === t.id ? "border-accent bg-accent-soft" : "border-line bg-surface-2 hover:border-line-strong")}>
            <span className="mb-1.5 block h-1 w-6 rounded-full" style={{ background: t.accent }} />
            <span className="block text-xs font-bold capitalize text-ink">{t.name}</span>
            <span className="line-clamp-2 text-[10px] leading-snug text-muted">{t.description}</span>
          </button>
        ))}
      </div>
      <Select value={draftLanguage} onChange={(e) => setDraftLanguage(e.target.value)} aria-label="Spoken language">
        {library.languages.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name}
          </option>
        ))}
      </Select>
      <Textarea value={draftPrompt} onChange={(e) => setDraftPrompt(e.target.value)} placeholder="Optional: describe the edit…" maxLength={500} />
      <Button variant="primary" className="w-full" loading={starting || analyzing} onClick={startAnalysis}>
        <Wand2 /> Build the edit automatically
      </Button>
    </div>
  ) : panel === "auto" ? (
    <AutomationPanel edl={edl} onFeature={(k, v) => rebuild({ features: { [k]: v } }, `${k} ${v ? "on" : "off"}`)} onSettings={(s) => rebuild({ settings: s }, "Pacing changed")} onRunPrompt={runPrompt} busy={promptBusy} notes={notes} />
  ) : panel === "transcript" ? (
    <TranscriptPanel sentences={project.transcript} language={project.language} time={time} onSeek={(src) => {
                  // Sentence times are source times. Lines that were cut have no position in
                  // the edit, so jump to the nearest clip boundary instead of an arbitrary spot.
                  const exact = sourceToTl(edl, src);
                  if (exact !== null) return setTime(exact);
                  const offsets = clipOffsets(edl);
                  for (let i = 0; i < edl.clips.length; i++) if (edl.clips[i].end >= src) return setTime(offsets[i]);
                  setTime(edl.duration);
                }} onEdit={editTranscript} />
  ) : panel === "style" ? (
    <StylePanel edl={edl} templates={library.templates} looks={library.looks} onTemplate={applyTemplate} onCaption={(p) => rebuild({ captionStyle: p }, "Captions styled")} onLook={(n) => rebuild({ look: n }, `Colour · ${n}`)} onAudio={(p) => rebuild({ audio: p }, "Audio settings")} onBackground={(p) => rebuild({ background: p }, "Background")} onAspect={(a) => rebuild({ aspect: a }, `Format · ${a}`)} aspect={aspect} />
  ) : panel === "music" ? (
    <MusicPanel edl={edl} tracks={library.music} onSelect={(id) => rebuild({ music: id }, id ? `Music · ${library.music.find((m) => m.id === id)?.title}` : "Music removed")} onMix={(v, d) => rebuild({ musicVolume: v, musicDuck: d }, "Music mix")} />
  ) : panel === "broll" ? (
    <BrollPanel edl={edl} assets={library.broll} onAdd={onAddBroll} onRemove={onRemoveBroll} onSeek={(t) => setTime(t)} />
  ) : (
    <DubPanel dubs={project.dubs} voices={library.voices} languages={library.languages} onDub={startDub} job={job} sample={project.transcript.find((s) => s.kind === "speech" && !s.deleted)?.text ?? ""} />
  );

  const statusTone = project.status === "ready" ? "success" : project.status === "failed" ? "danger" : "accent";

  return (
    <div className="-m-4 flex h-[calc(100vh-3.5rem)] flex-col sm:-m-6 lg:-m-8 lg:h-screen">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-2 sm:px-3">
        <Link href="/dashboard" className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-2 hover:bg-surface-2 hover:text-ink" aria-label="Back to dashboard">
          <ArrowLeft />
        </Link>
        <input value={titleDraft} onChange={(e) => setTitleDraft(e.target.value)} onBlur={saveTitle} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} aria-label="Project title" className="w-28 min-w-0 truncate rounded-md bg-transparent px-2 py-1 text-sm font-bold text-ink focus:bg-surface-2 focus:outline-none sm:w-72" />
        <Badge tone={statusTone} className="hidden sm:inline-flex">
          {analyzing ? "Analyzing" : project.status === "rendering" ? "Rendering" : project.status}
        </Badge>
        <div className="mx-auto hidden md:block">
          <Segmented size="sm" value={mode} onChange={changeMode} options={[{ value: "simple", label: "Simple" }, { value: "pro", label: "Pro" }]} />
        </div>
        <div className="ml-auto flex items-center gap-0.5">
          <span className="mr-1 hidden items-center gap-1 text-[11px] text-muted sm:flex" aria-live="polite">
            {saveState === "saving" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : saveState === "saved" ? <Check className="h-3.5 w-3.5 text-success" /> : saveState === "error" ? <AlertTriangle className="h-3.5 w-3.5 text-danger" /> : <Save className="h-3.5 w-3.5" />}
            {saveState === "saving" ? "Saving" : saveState === "saved" ? "Saved" : saveState === "error" ? "Error" : "Autosave"}
          </span>
          <IconButton label="Undo (⌘Z)" tipPos="bottom" onClick={() => history("undo")} disabled={!canUndo}>
            <Undo2 />
          </IconButton>
          <IconButton label="Redo (⇧⌘Z)" tipPos="bottom" onClick={() => history("redo")} disabled={!canRedo}>
            <Redo2 />
          </IconButton>
          <IconButton label="Version history" tipPos="bottom" onClick={() => setShowHistory(true)}>
            <History />
          </IconButton>
          <Button variant="primary" size="sm" className="ml-2 h-9" onClick={() => setShowExport(true)} disabled={!edl}>
            <Download /> Export
          </Button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="order-2 flex min-h-0 flex-1 flex-col border-t border-line bg-surface lg:order-1 lg:w-[340px] lg:flex-none lg:border-r lg:border-t-0">
          <div className="flex shrink-0 items-center gap-1 border-b border-line p-1.5">
          <div className="flex min-w-0 gap-1 overflow-x-auto" role="tablist">
            {PANELS.map((p) => (
              <button key={p.key} type="button" role="tab" aria-selected={panel === p.key} onClick={() => setPanel(p.key)} className={cn("flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition-colors", panel === p.key ? "bg-surface-3 text-ink" : "text-muted hover:text-ink")}>
                <p.icon className="h-4 w-4" />
                <span className="hidden sm:inline">{p.label}</span>
                {p.key === "dub" && dubbing && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />}
              </button>
            ))}
          </div>
          <div className="ml-auto shrink-0 pl-1 md:hidden">
            <Segmented size="sm" value={mode} onChange={changeMode} options={[{ value: "simple", label: "Simple" }, { value: "pro", label: "Pro" }]} />
          </div>
          </div>
          <div className="min-h-0 flex-1">{panelContent}</div>
        </aside>
        <section className="order-1 flex min-h-0 w-full min-w-0 flex-col lg:order-2 lg:flex-1">
          <div className="h-[38vh] min-h-[240px] shrink-0 p-3 lg:h-auto lg:min-h-0 lg:flex-1">
            {analyzing ? (
              <ProgressOverlay job={job} title="Building your edit" subtitle="Transcribing, detecting silences and scenes, then writing the edit decision list." />
            ) : edl ? (
              <Player ref={playerRef} edl={edl} faces={initial.analysis?.faces ?? []} sourceUrl={project.sourceUrl} poster={project.poster} time={time} playing={playing} muted={muted} aspect={aspect} onAspect={(a) => rebuild({ aspect: a }, `Format · ${a}`)} onTime={setTime} onPlaying={setPlaying} onMute={setMuted} dub={project.dubs.find((d) => d.status === "ready") ?? null} />
            ) : (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-surface p-6 text-center">
                <Sparkles className="h-8 w-8 text-accent" />
                <h2 className="mt-3 text-lg font-bold text-ink">Raw footage, not edited yet</h2>
                <p className="mt-1 max-w-sm text-sm text-muted">Pick a style on the left and let Montage build the first cut. Every later change is saved as a version.</p>
              </div>
            )}
          </div>
          {edl && tips && (
            <div className="flex shrink-0 items-center gap-2 border-t border-line bg-accent-soft/50 px-3 py-1.5 text-xs text-ink-2">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span className="min-w-0 truncate">
                <Kbd>Space</Kbd> play &middot; drag a clip's edges to trim &middot; delete a transcript line to cut it &middot; type a prompt above to restyle
              </span>
              <button
                type="button"
                aria-label="Hide tips"
                className="ml-auto shrink-0 rounded p-1 text-muted hover:bg-surface-2 hover:text-ink"
                onClick={() => {
                  setTips(false);
                  try {
                    window.localStorage.setItem("montage_tips", "off");
                  } catch {
                    /* ignore */
                  }
                }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {edl && (
            <div className="relative shrink-0 border-t border-line bg-surface" style={{ height: mode === "pro" ? 272 : 176 }}>
              {mode === "pro" ? <Timeline edl={edl} poster={project.poster} time={time} selectedId={selectedId} zoom={zoom} onZoom={setZoom} onSeek={setTime} onSelect={setSelectedId} onTrim={onTrim} onSplit={onSplit} onDelete={onDeleteClip} /> : <Storyboard edl={edl} poster={project.poster} time={time} onSeek={setTime} selectedId={selectedId} onSelect={setSelectedId} />}
            </div>
          )}
        </section>
      </div>

      <ExportDialog
        open={showExport}
        onClose={() => setShowExport(false)}
        projectId={project.id}
        title={project.title}
        edl={edl}
        presets={library.presets}
        exports={project.exports}
        job={job}
        playerRef={playerRef}
        onStarted={(j) => {
          setJob(j);
          setProject((p) => ({ ...p, status: "rendering" }));
        }}
        onRefresh={async () => {
          const d = await api<{ project: ProjectDetail }>(`/api/projects/${project.id}`);
          setProject(d.project);
        }}
      />
      <HistoryDialog open={showHistory} onClose={() => setShowHistory(false)} versions={project.versions} historyIndex={project.historyIndex} onRestore={(id) => void history(`v:${id}`)} />
    </div>
  );
}

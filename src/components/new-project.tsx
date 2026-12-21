"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { ArrowLeft, ArrowRight, Check, Clapperboard, Languages, Monitor, RectangleVertical, Smartphone, Sparkles, Square, Upload, Wand2, type LucideIcon } from "lucide-react";
import { api, cn, errorMessage, shortDur } from "@/lib/client";
import { Badge, Button, Card, Field, Progress, Segmented, Select, Textarea, useToast } from "@/components/ui";
import type { Aspect } from "@/lib/types";

export interface SampleClip {
  id: string;
  name: string;
  url: string;
  poster: string;
  duration: number;
}

interface TemplateCard {
  id: string;
  name: string;
  description: string;
  accent: string;
  aspect: Aspect;
}

const PROMPTS = [
  "make it fast-paced with bold captions and lo-fi music",
  "calm and cinematic with serif captions and a teal & orange look",
  "9:16 reel with karaoke captions and punch-in zooms",
  "keep only the highlights, under 60 seconds, with upbeat music",
  "clean audio, blur the background, minimal captions",
];

const ASPECT_META: { value: Aspect; label: string; icon: LucideIcon; note: string }[] = [
  { value: "16:9", label: "YouTube", icon: Monitor, note: "Landscape" },
  { value: "9:16", label: "Reels · Shorts", icon: RectangleVertical, note: "Vertical" },
  { value: "1:1", label: "Square", icon: Square, note: "Feed" },
  { value: "4:5", label: "Portrait", icon: Smartphone, note: "Instagram" },
];

function probeVideo(file: File): Promise<{ duration: number; poster: string }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "metadata";
    video.playsInline = true;
    const finish = (duration: number, poster: string) => {
      URL.revokeObjectURL(url);
      resolve({ duration, poster });
    };
    video.onloadedmetadata = () => {
      const duration = Math.round((video.duration || 0) * 10) / 10;
      video.currentTime = Math.min(0.6, duration / 2);
      video.onseeked = () => {
        try {
          const canvas = document.createElement("canvas");
          const w = 640;
          canvas.width = w;
          canvas.height = Math.round((w * video.videoHeight) / Math.max(1, video.videoWidth));
          canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
          finish(duration, canvas.toDataURL("image/jpeg", 0.7));
        } catch {
          finish(duration, "");
        }
      };
    };
    video.onerror = () => finish(0, "");
    video.src = url;
  });
}

export function NewProject({ samples, templates, languages, defaultAspect, defaultTemplate = "vlog" }: { samples: SampleClip[]; templates: TemplateCard[]; languages: { code: string; name: string }[]; music: unknown; broll: unknown; defaultAspect: Aspect; defaultTemplate?: string }) {
  const router = useRouter();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [source, setSource] = useState<{ url: string; name: string; poster: string; duration: number; sizeBytes: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [template, setTemplate] = useState(defaultTemplate);
  const [aspect, setAspect] = useState<Aspect>(defaultAspect);
  const [language, setLanguage] = useState("en");
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      toast.push("Choose a video file (MP4, WebM or MOV).", "error");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const meta = await probeVideo(file);
      const form = new FormData();
      form.append("file", file);
      form.append("duration", String(meta.duration));
      const res = await api<{ asset: { url: string } }>("/api/media/upload", { method: "POST", body: form });
      setSource({ url: res.asset.url, name: file.name, poster: meta.poster, duration: meta.duration || 60, sizeBytes: file.size });
      if (!title) setTitle(file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 60));
      if (!meta.duration) toast.push("Could not read the duration, assuming 60 s.", "info");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void handleFile(e.dataTransfer.files?.[0]);
  };

  const create = async () => {
    if (!source) return;
    setCreating(true);
    setError("");
    try {
      const res = await api<{ project: { id: string } }>("/api/projects", {
        json: { title: title || "Untitled project", template, aspect, sourceUrl: source.url, sourceName: source.name, poster: source.poster, duration: source.duration, sizeBytes: source.sizeBytes, language, prompt },
      });
      await api(`/api/projects/${res.project.id}/analyze`, { json: { template, language, prompt } });
      router.push(`/projects/${res.project.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setCreating(false);
    }
  };

  const steps = ["Upload", "Choose a style", "Preview & export"];

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/dashboard" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Back to dashboard
      </Link>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">New project</h1>
      <ol className="mt-4 flex items-center gap-2 sm:gap-4">
        {steps.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold", i < step ? "border-accent bg-accent text-accent-ink" : i === step ? "border-accent text-accent" : "border-line text-muted")}>
              {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <span className={cn("hidden text-[13px] font-semibold sm:block", i === step ? "text-ink" : "text-muted")}>{s}</span>
            {i < steps.length - 1 && <span className="h-px flex-1 bg-line" />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <Card className="p-6">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn(
                "flex min-h-[280px] flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition-colors",
                dragging ? "border-accent bg-accent-soft" : "border-line-strong bg-surface-2",
              )}
            >
              {uploading ? (
                <>
                  <Sparkles className="h-8 w-8 text-accent" />
                  <p className="mt-3 text-sm font-semibold text-ink">Uploading and generating a proxy…</p>
                  <Progress value={100} className="mt-4 max-w-xs animate-pulse" />
                </>
              ) : source ? (
                <>
                  <video src={source.url} className="max-h-48 rounded-xl border border-line" muted playsInline controls />
                  <p className="mt-3 truncate text-sm font-semibold text-ink">{source.name}</p>
                  <p className="text-xs text-muted">
                    {shortDur(source.duration)} · {(source.sizeBytes / 1e6).toFixed(1)} MB · proxy ready
                  </p>
                  <Button size="sm" className="mt-3" onClick={() => inputRef.current?.click()}>
                    Replace file
                  </Button>
                </>
              ) : (
                <>
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                    <Upload className="h-7 w-7" />
                  </span>
                  <p className="mt-4 text-base font-bold text-ink">Drop a video here</p>
                  <p className="mt-1 max-w-xs text-sm text-muted">MP4, WebM or MOV up to 250 MB. A low-resolution proxy is created so editing stays smooth.</p>
                  <Button variant="primary" className="mt-5" onClick={() => inputRef.current?.click()}>
                    Choose file
                  </Button>
                </>
              )}
              <input ref={inputRef} type="file" accept="video/*" className="hidden" onChange={(e: ChangeEvent<HTMLInputElement>) => void handleFile(e.target.files?.[0])} />
            </div>
            <Field label="Project title" className="mt-5">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Week 4 lecture — final cut" className="h-10 w-full rounded-lg border border-line bg-surface-2 px-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25" />
            </Field>
          </Card>
          <Card className="p-5">
            <p className="text-sm font-bold text-ink">Or try a sample clip</p>
            <p className="mb-3 text-xs text-muted">Seeded footage with a 1:30 proxy recording, so the automations have something to chew on.</p>
            <div className="grid grid-cols-2 gap-2.5">
              {samples.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSource({ url: s.url, name: s.name, poster: s.poster, duration: 90, sizeBytes: 0 });
                    if (!title) setTitle(s.name.replace(/\.mp4$/, ""));
                  }}
                  className={cn("group overflow-hidden rounded-xl border text-left transition", source?.url === s.url ? "border-accent" : "border-line hover:border-line-strong")}
                >
                  <img src={s.poster} alt="" className="aspect-video w-full object-cover" />
                  <span className="block truncate px-2.5 py-2 text-xs font-semibold text-ink">{s.name.replace(".mp4", "")}</span>
                </button>
              ))}
            </div>
          </Card>
        </div>
      )}

      {step === 1 && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <p className="mb-2 text-sm font-bold text-ink">Style template</p>
            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {templates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTemplate(t.id);
                    if (t.id === "business" && aspect === "16:9") setAspect("4:5");
                  }}
                  className={cn("rounded-xl border p-3.5 text-left transition", template === t.id ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-line-strong")}
                >
                  <span className="mb-2 block h-1.5 w-8 rounded-full" style={{ background: t.accent }} />
                  <span className="block text-sm font-bold capitalize text-ink">{t.name}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-muted">{t.description}</span>
                </button>
              ))}
            </div>
            <p className="mb-2 mt-6 text-sm font-bold text-ink">Describe the edit (optional)</p>
            <Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="make it fast-paced with bold captions and lo-fi music" maxLength={500} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PROMPTS.map((p) => (
                <button key={p} type="button" onClick={() => setPrompt(p)} className={cn("rounded-full border px-3 py-1 text-xs transition", prompt === p ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-2 hover:border-line-strong")}>
                  {p}
                </button>
              ))}
            </div>
          </div>
          <Card className="h-fit p-5">
            <p className="text-sm font-bold text-ink">Format</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {ASPECT_META.map((a) => (
                <button key={a.value} type="button" onClick={() => setAspect(a.value)} className={cn("flex items-center gap-3 rounded-xl border p-3 text-left transition", aspect === a.value ? "border-accent bg-accent-soft" : "border-line bg-surface-2 hover:border-line-strong")}>
                  <a.icon className="h-5 w-5 text-accent" />
                  <span>
                    <span className="block text-sm font-bold text-ink">{a.label}</span>
                    <span className="block text-xs text-muted">
                      {a.value} · {a.note}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <Field label="Spoken language" hint="Whisper auto-detects" className="mt-5">
              <Select value={language} onChange={(e) => setLanguage(e.target.value)}>
                {languages.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="mt-5 flex items-center gap-2 rounded-xl border border-line bg-surface-2 p-3 text-xs text-muted">
              <Languages className="h-4 w-4 shrink-0 text-accent" />
              Captions support Tamil, Hindi and 12 more languages. You can also dub the voice-over later.
            </div>
          </Card>
        </div>
      )}

      {step === 2 && (
        <Card className="mt-6 p-6">
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
              <Clapperboard className="h-7 w-7" />
            </span>
            <h2 className="text-xl font-bold text-ink">{title || "Untitled project"}</h2>
            <p className="max-w-md text-sm text-muted">
              Montage will transcribe the audio, detect silences, scenes, faces and beats, then build a <span className="text-ink-2">{templates.find((t) => t.id === template)?.name}</span> edit for <span className="text-ink-2">{aspect}</span>.
            </p>
            <div className="flex flex-wrap justify-center gap-1.5">
              <Badge tone="accent">Auto-cut silence</Badge>
              <Badge tone="accent">Styled captions</Badge>
              <Badge tone="accent">Punch-in zooms</Badge>
              <Badge tone="accent">Music ducking</Badge>
              <Badge tone="accent">Speaker tracking</Badge>
            </div>
            {prompt && <p className="max-w-md rounded-xl border border-line bg-surface-2 px-4 py-3 text-left text-sm text-ink-2">“{prompt}”</p>}
            {error && <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
            <div className="mt-2 flex gap-2">
              <Button variant="ghost" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button variant="primary" size="lg" loading={creating} onClick={create}>
                <Wand2 className="h-4 w-4" /> Build the edit
              </Button>
            </div>
          </div>
        </Card>
      )}

      {step < 2 && (
        <div className="mt-6 flex items-center justify-between">
          <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
            <ArrowLeft /> Back
          </Button>
          <Button variant="primary" disabled={!source || uploading} onClick={() => setStep((s) => s + 1)}>
            Continue <ArrowRight />
          </Button>
        </div>
      )}
      {error && step !== 2 && <p className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

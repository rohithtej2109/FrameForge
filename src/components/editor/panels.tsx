"use client";

import { useEffect, useRef, useState } from "react";
import { AudioLines, Captions, Eraser, Image as ImageIcon, Languages, Mic, Music2, Pause, Play, Plus, Scissors, Sparkles, Star, Trash2, Wand2, X } from "lucide-react";
import { cn, clock, shortDur, withToken } from "@/lib/client";
import { Badge, Button, IconButton, Progress, Segmented, Select, Toggle, useToast } from "@/components/ui";
import type { Aspect, BrollAsset, CaptionStyle, DubTrack, Edl, Features, JobView, Sentence, StyleTemplate, MusicTrack, ExportPreset } from "@/lib/editor-types";
import { ASPECTS } from "@/lib/library";

/* ------------------------------------------------------------------ */
/* Transcript – edit by text                                           */
/* ------------------------------------------------------------------ */

function retokenize(words: { text: string; start: number; end: number }[], text: string) {
  const start = words[0]?.start ?? 0;
  const end = words[words.length - 1]?.end ?? start + 1;
  const parts = text.split(/\s+/).filter(Boolean);
  const span = Math.max(0.1, end - start) / Math.max(1, parts.length);
  return parts.map((t, i) => ({ text: t, start: start + i * span, end: start + (i + 1) * span }));
}

export function TranscriptPanel({ sentences, language, time, onSeek, onEdit }: { sentences: Sentence[]; language: string; time: number; onSeek: (t: number) => void; onEdit: (s: Sentence[]) => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const removed = sentences.filter((s) => s.deleted).length;
  const fillers = sentences.filter((s) => s.kind !== "speech" && !s.deleted).length;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
        <div>
          <p className="text-[13px] font-bold text-ink">Transcript</p>
          <p className="text-[11px] text-muted">Delete a line to cut its clip. Edit text to change the caption.</p>
        </div>
        <Badge tone="info" className="uppercase">
          {language}
        </Badge>
      </div>
      <div className="flex items-center gap-1.5 px-4 pb-2">
        <Button size="sm" variant="ghost" className="whitespace-nowrap" onClick={() => onEdit(sentences.map((s) => ({ ...s, deleted: s.kind !== "speech" })))} disabled={!fillers}>
          <Eraser /> Remove fillers ({fillers})
        </Button>
        <Button size="sm" variant="ghost" className="whitespace-nowrap" onClick={() => onEdit(sentences.map((s) => ({ ...s, deleted: false })))} disabled={!removed}>
          Restore all
        </Button>
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-4">
        {sentences.map((s) => {
          const isActive = !s.deleted && time >= s.start && time <= s.end;
          return (
            <div key={s.id} className={cn("group rounded-xl border p-3 transition-colors", s.deleted ? "border-dashed border-line-strong opacity-60" : isActive ? "border-accent bg-accent-soft/40" : "border-line bg-surface-2/60 hover:border-line-strong")}>
              <div className="flex items-center gap-2 text-[11px] text-muted">
                <button type="button" className="font-mono hover:text-accent" onClick={() => onSeek(s.start)} title="Jump to this line">
                  {clock(s.start)}–{clock(s.end)}
                </button>
                {s.kind !== "speech" && (
                  <Badge tone="warning" className="capitalize">
                    {s.kind}
                  </Badge>
                )}
                {s.score >= 0.9 && !s.deleted && (
                  <Badge tone="accent">
                    <Star className="h-3 w-3 fill-current" /> highlight
                  </Badge>
                )}
                <span className="ml-auto flex items-center gap-0.5 opacity-60 transition group-hover:opacity-100 focus-within:opacity-100">
                  {editing === s.id ? (
                    <>
                      <IconButton
                        label="Save text"
                        onClick={() => {
                          onEdit(sentences.map((x) => (x.id === s.id ? { ...x, text: draft.trim() || x.text, words: draft.trim() ? retokenize(x.words, draft.trim()) : x.words } : x)));
                          setEditing(null);
                        }}
                      >
                        <Sparkles />
                      </IconButton>
                      <IconButton label="Cancel" onClick={() => setEditing(null)}>
                        <X />
                      </IconButton>
                    </>
                  ) : (
                    <>
                      <IconButton label="Edit text" onClick={() => (setEditing(s.id), setDraft(s.text))} disabled={s.deleted}>
                        <Captions />
                      </IconButton>
                      <IconButton label={s.deleted ? "Restore line" : "Delete line"} onClick={() => onEdit(sentences.map((x) => (x.id === s.id ? { ...x, deleted: !x.deleted } : x)))}>
                        <Trash2 />
                      </IconButton>
                    </>
                  )}
                </span>
              </div>
              {editing === s.id ? (
                <textarea value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus className="mt-1.5 min-h-[60px] w-full rounded-lg border border-line bg-bg p-2 text-[13px] leading-relaxed text-ink focus:border-accent focus:outline-none" />
              ) : (
                <p className={cn("mt-1 text-[13px] leading-relaxed", s.deleted ? "text-muted line-through" : "text-ink")}>{s.text}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Automation (simple mode)                                            */
/* ------------------------------------------------------------------ */

export interface FeatureMeta {
  key: keyof Features;
  label: string;
  description: string;
}

export const FEATURE_LIST: FeatureMeta[] = [
  { key: "autoCut", label: "Auto-cut silence & fillers", description: "Removes pauses, “um”, “uh” and repeated takes." },
  { key: "captions", label: "Auto captions", description: "Speech-to-text subtitles, animated and styled." },
  { key: "highlights", label: "Highlight cut", description: "Keeps only the best moments, capped at 60 s." },
  { key: "reel", label: "Reel / Shorts maker", description: "9:16 with the speaker tracked and kept in frame." },
  { key: "tracking", label: "Speaker tracking", description: "Auto-framing follows the face." },
  { key: "broll", label: "Auto B-roll", description: "Matches stock clips to what is being said." },
  { key: "beatSync", label: "Beat-sync editing", description: "Cuts and transitions land on the beat." },
  { key: "zooms", label: "Punch-in zooms", description: "Zooms and jump cuts based on pacing." },
  { key: "color", label: "Colour correction", description: "Fixes exposure and white balance, adds a look." },
  { key: "audio", label: "Audio cleanup", description: "Noise removal, voice enhance, auto leveling." },
  { key: "music", label: "Smart background music", description: "Mood-matched, royalty-free. Ducks under speech." },
  { key: "bgRemoval", label: "Background removal", description: "Replace the background without a green screen." },
];

const FEATURE_SECTIONS: { title: string; icon: typeof Wand2; keys: (keyof Features)[] }[] = [
  { title: "Cut & pacing", icon: Scissors, keys: ["autoCut", "highlights", "beatSync"] },
  { title: "Text", icon: Captions, keys: ["captions"] },
  { title: "Picture", icon: ImageIcon, keys: ["reel", "tracking", "zooms", "broll", "color", "bgRemoval"] },
  { title: "Sound", icon: Music2, keys: ["music", "audio"] },
];

export function PromptBox({ onRun, busy }: { onRun: (p: string) => void; busy: boolean }) {
  const [value, setValue] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onRun(value.trim());
        setValue("");
      }}
      className="flex items-center gap-1.5 rounded-xl border border-accent/40 bg-accent-soft/60 p-1.5 pl-3"
    >
      <Wand2 className="h-4 w-4 shrink-0 text-accent" />
      <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Describe the edit… e.g. fast-paced, bold captions, lo-fi" className="min-w-0 flex-1 bg-transparent text-[13px] text-ink placeholder:text-muted focus:outline-none" />
      <button type="submit" disabled={busy || !value.trim()} className="flex h-8 items-center gap-1 rounded-lg bg-accent px-2.5 text-xs font-bold text-accent-ink disabled:opacity-50">
        <Sparkles className="h-3.5 w-3.5" /> Apply
      </button>
    </form>
  );
}

export function AutomationPanel({ edl, onFeature, onSettings, onRunPrompt, busy, notes }: { edl: Edl; onFeature: (k: keyof Features, v: boolean) => void; onSettings: (s: Partial<Edl["settings"]>) => void; onRunPrompt: (p: string) => void; busy: boolean; notes: string[] }) {
  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 px-4 pb-3 pt-3">
        <PromptBox onRun={onRunPrompt} busy={busy} />
        {notes.length > 0 && (
          <div className="rounded-xl border border-line bg-surface-2 p-3 text-xs">
            <p className="mb-1 flex items-center gap-1 font-bold text-ink">
              <Sparkles className="h-3.5 w-3.5 text-accent" /> Interpreted as
            </p>
            <ul className="space-y-0.5 text-ink-2">
              {notes.map((n) => (
                <li key={n}>· {n}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-surface-2 p-2">
            <p className="text-sm font-extrabold tabular text-ink">{shortDur(Math.round(edl.stats.removedSilence))}</p>
            <p className="text-[10px] text-muted">silence cut</p>
          </div>
          <div className="rounded-lg bg-surface-2 p-2">
            <p className="text-sm font-extrabold tabular text-ink">{edl.stats.removedFillers}</p>
            <p className="text-[10px] text-muted">fillers removed</p>
          </div>
          <div className="rounded-lg bg-surface-2 p-2">
            <p className="text-sm font-extrabold tabular text-ink">{Math.round((1 - edl.duration / Math.max(1, edl.sourceDuration)) * 100)}%</p>
            <p className="text-[10px] text-muted">shorter</p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-ink">Pacing</span>
          <Segmented size="sm" value={edl.settings.pacing} onChange={(p) => onSettings({ pacing: p, maxPauseMs: p === "calm" ? 750 : p === "steady" ? 500 : p === "fast" ? 350 : 250 })} options={[{ value: "calm", label: "Calm" }, { value: "steady", label: "Steady" }, { value: "fast", label: "Fast" }, { value: "snappy", label: "Snappy" }]} />
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto border-t border-line px-4 py-3">
        {FEATURE_SECTIONS.map((section) => (
            <section key={section.title} className="mb-4 last:mb-0">
              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">
                <section.icon className="h-3.5 w-3.5 text-accent" />
                {section.title}
              </p>
              <div className="space-y-3">
                {FEATURE_LIST.filter((f) => section.keys.includes(f.key)).map((f) => (
                  <Toggle key={f.key} checked={!!edl.features[f.key]} onChange={(v) => onFeature(f.key, v)} label={f.label} description={f.description} />
                ))}
              </div>
            </section>
          ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Style                                                               */
/* ------------------------------------------------------------------ */

const CAPTION_COLORS = ["#FFFFFF", "#FFE14D", "#FF8A3D", "#7FD1FF", "#B79CFF", "#4ADE80", "#111318"];

export function StylePanel({ edl, templates, looks, onTemplate, onCaption, onLook, onAudio, onBackground, onAspect, aspect }: { edl: Edl; templates: StyleTemplate[]; looks: { name: string; swatch: string }[]; onTemplate: (id: string) => void; onCaption: (p: Partial<CaptionStyle>) => void; onLook: (name: string) => void; onAudio: (p: Partial<Edl["audio"]>) => void; onBackground: (p: Partial<Edl["background"]>) => void; onAspect: (a: Aspect) => void; aspect: Aspect }) {
  const cs = edl.captionStyle;
  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-3">
      <section>
        <p className="mb-2 text-[13px] font-bold text-ink">Style templates</p>
        <div className="grid grid-cols-2 gap-2">
          {templates.map((t) => (
            <button key={t.id} type="button" onClick={() => onTemplate(t.id)} className={cn("rounded-xl border p-2.5 text-left transition", edl.notes.some((n) => n === `Template: ${t.name}`) ? "border-accent bg-accent-soft" : "border-line bg-surface-2 hover:border-line-strong")}>
              <span className="mb-1.5 block h-1 w-6 rounded-full" style={{ background: t.accent }} />
              <span className="block text-xs font-bold capitalize text-ink">{t.name}</span>
            </button>
          ))}
        </div>
      </section>
      <section>
        <p className="mb-2 text-[13px] font-bold text-ink">Format</p>
        <Segmented size="sm" value={aspect} onChange={onAspect} options={ASPECTS.map((a) => ({ value: a, label: a }))} />
      </section>
      <section>
        <p className="mb-2 text-[13px] font-bold text-ink">Captions</p>
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <Select value={cs.font} onChange={(e) => onCaption({ font: e.target.value as CaptionStyle["font"] })} aria-label="Caption font">
              <option value="bold">Bold sans</option>
              <option value="clean">Clean sans</option>
              <option value="serif">Elegant serif</option>
              <option value="mono">Monospace</option>
            </Select>
            <Select value={cs.animation} onChange={(e) => onCaption({ animation: e.target.value as CaptionStyle["animation"] })} aria-label="Caption animation">
              <option value="pop">Pop</option>
              <option value="slide">Slide up</option>
              <option value="fade">Fade</option>
              <option value="karaoke">Karaoke</option>
              <option value="none">None</option>
            </Select>
            <Select value={cs.bg} onChange={(e) => onCaption({ bg: e.target.value as CaptionStyle["bg"] })} aria-label="Caption background">
              <option value="pill">Pill</option>
              <option value="box">Box</option>
              <option value="karaoke">Karaoke highlight</option>
              <option value="none">No background</option>
            </Select>
            <Select value={cs.position} onChange={(e) => onCaption({ position: e.target.value as CaptionStyle["position"] })} aria-label="Caption position">
              <option value="bottom">Bottom</option>
              <option value="center">Centre</option>
              <option value="top">Top</option>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {CAPTION_COLORS.map((c) => (
                <button key={c} type="button" aria-label={`Caption colour ${c}`} onClick={() => onCaption({ color: c })} className={cn("h-6 w-6 rounded-full border-2", cs.color === c ? "border-accent" : "border-transparent")} style={{ background: c }} />
              ))}
            </div>
            <Segmented size="sm" value={cs.size} onChange={(s) => onCaption({ size: s })} options={[{ value: "sm", label: "S" }, { value: "md", label: "M" }, { value: "lg", label: "L" }]} />
          </div>
        </div>
      </section>
      <section>
        <p className="mb-2 text-[13px] font-bold text-ink">Colour look</p>
        <div className="grid grid-cols-3 gap-2">
          {looks.map((l) => (
            <button key={l.name} type="button" onClick={() => onLook(l.name)} className={cn("rounded-xl border p-1.5 text-left transition", edl.color.look === l.name ? "border-accent" : "border-line hover:border-line-strong")}>
              <span className="block h-8 rounded-lg" style={{ background: l.swatch }} />
              <span className="mt-1 block truncate text-[11px] font-semibold text-ink">{l.name}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="space-y-3">
        <p className="text-[13px] font-bold text-ink">Audio & background</p>
        <Toggle checked={edl.audio.noiseRemoval} onChange={(v) => onAudio({ noiseRemoval: v })} label="Noise removal" />
        <Toggle checked={edl.audio.voiceEnhance} onChange={(v) => onAudio({ voiceEnhance: v })} label="Voice enhancement" description="Adds presence and clarity to speech." />
        <Toggle checked={edl.audio.autoLevel} onChange={(v) => onAudio({ autoLevel: v })} label="Auto volume leveling" description="Music ducks under speech automatically." />
        <Toggle checked={edl.background.remove} onChange={(v) => onBackground({ remove: v, replacement: v ? (edl.background.replacement === "none" ? "blur" : edl.background.replacement) : "none" })} label="Remove background" description="No green screen needed." />
        {edl.background.remove && (
          <Select value={edl.background.replacement} onChange={(e) => onBackground({ replacement: e.target.value })} aria-label="Background replacement">
            <option value="blur">Blurred original</option>
            <option value="studio">Studio gradient</option>
            <option value="color:#1f2937">Solid slate</option>
            <option value="color:#7c2d12">Solid terracotta</option>
          </Select>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Music                                                               */
/* ------------------------------------------------------------------ */

let previewAudio: HTMLAudioElement | null = null;
/** Plays a real preview of a library track; returns whether it is now playing. */
export function togglePreview(trackId: string, onChange?: (playing: boolean) => void): boolean {
  if (previewAudio?.dataset.track === trackId && !previewAudio.paused) {
    previewAudio.pause();
    onChange?.(false);
    return false;
  }
  previewAudio?.pause();
  const audio = new Audio(`/music/${trackId}.mp3`);
  audio.dataset.track = trackId;
  audio.volume = 0.7;
  audio.onended = () => onChange?.(false);
  void audio.play().catch(() => onChange?.(false));
  previewAudio = audio;
  onChange?.(true);
  return true;
}

export function MusicPanel({ edl, tracks, onSelect, onMix }: { edl: Edl; tracks: MusicTrack[]; onSelect: (id: string | null) => void; onMix: (volume: number, duck: boolean) => void }) {
  const [mood, setMood] = useState("all");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const moods = ["all", ...Array.from(new Set(tracks.map((t) => t.mood)))];
  const list = tracks.filter((t) => mood === "all" || t.mood === mood);
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pb-2 pt-3">
        <p className="text-[13px] font-bold text-ink">Smart music</p>
        <p className="text-[11px] text-muted">Royalty-free tracks matched to the mood of the edit.</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {moods.map((m) => (
            <button key={m} type="button" onClick={() => setMood(m)} className={cn("rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize transition", mood === m ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-2 hover:border-line-strong")}>
              {m}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
        <button type="button" onClick={() => onSelect(null)} className={cn("flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition", !edl.music.id ? "border-accent bg-accent-soft" : "border-line bg-surface-2/60 hover:border-line-strong")}>
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-3 text-muted">
            <X className="h-4 w-4" />
          </span>
          <span className="text-[13px] font-semibold text-ink">No music</span>
        </button>
        {list.map((t) => {
          const selected = edl.music.id === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelect(t.id)}
              className={cn("flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition", selected ? "border-accent bg-accent-soft" : "border-line bg-surface-2/60 hover:border-line-strong")}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#0e1014]" style={{ background: t.color }}>
                <Music2 className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-ink">{t.title}</span>
                <span className="block truncate text-[11px] text-muted">
                  {t.artist} · {t.mood} · {t.bpm} BPM
                </span>
              </span>
              <span
                role="button"
                tabIndex={0}
                aria-label={`Preview ${t.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  togglePreview(t.id, (on) => setPlayingId(on ? t.id : null));
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-3 text-ink-2 hover:text-accent"
              >
                {playingId === t.id ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </span>
            </button>
          );
        })}
      </div>
      {edl.music.id && (
        <div className="space-y-2 border-t border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <AudioLines className="h-4 w-4 text-accent" />
            <input type="range" min={0} max={1} step={0.05} value={edl.music.volume} onChange={(e) => onMix(Number(e.target.value), edl.music.duck)} className="flex-1 accent-[var(--accent)]" aria-label="Music volume" />
            <span className="w-9 text-right font-mono text-xs text-ink-2">{Math.round(edl.music.volume * 100)}%</span>
          </div>
          <Toggle checked={edl.music.duck} onChange={(d) => onMix(edl.music.volume, d)} label="Duck under speech" description="Lowers music whenever someone is talking." />
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* B-roll                                                              */
/* ------------------------------------------------------------------ */

export function BrollPanel({ edl, assets, onAdd, onRemove, onSeek }: { edl: Edl; assets: BrollAsset[]; onAdd: (a: BrollAsset) => void; onRemove: (id: string) => void; onSeek: (t: number) => void }) {
  const [q, setQ] = useState("");
  const list = assets.filter((a) => !q || `${a.title} ${a.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pb-2 pt-3">
        <p className="text-[13px] font-bold text-ink">B-roll</p>
        <p className="text-[11px] text-muted">Suggestions matched to the transcript. Click a clip to place it at the playhead.</p>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search stock clips…" className="mt-2 h-9 w-full rounded-lg border border-line bg-surface-2 px-3 text-[13px] text-ink placeholder:text-muted focus:border-accent focus:outline-none" />
      </div>
      {edl.broll.length > 0 && (
        <div className="border-y border-line bg-surface-2/60 px-4 py-2">
          <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted">In this edit</p>
          {edl.broll.map((b) => (
            <div key={b.id} className="flex items-center gap-2 py-0.5 text-xs">
              <button type="button" className="font-mono text-accent hover:underline" onClick={() => onSeek(b.at)}>
                {clock(b.at)}
              </button>
              <span className="truncate text-ink">{b.title}</span>
              <IconButton label="Remove B-roll" className="ml-auto h-6 w-6" onClick={() => onRemove(b.id)}>
                <Trash2 />
              </IconButton>
            </div>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-2">
        {list.map((a) => (
          <button key={a.id} type="button" onClick={() => onAdd(a)} className="group flex w-full items-center gap-3 rounded-xl border border-line bg-surface-2/60 p-2 text-left transition hover:border-accent">
            {a.type === "image" ? <img src={a.url} alt="" className="h-12 w-20 shrink-0 rounded-lg object-cover" /> : <video src={withToken(a.url)} muted className="h-12 w-20 shrink-0 rounded-lg object-cover" />}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold text-ink">{a.title}</span>
              <span className="block truncate text-[11px] text-muted">{a.type} · {a.tags.slice(0, 3).join(", ")}</span>
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft text-accent">
              <Plus className="h-4 w-4" />
            </span>
          </button>
        ))}
        {list.length === 0 && (
          <p className="py-6 text-center text-xs text-muted">
            No matches. <ImageIcon className="mx-auto mb-1 h-4 w-4" />
          </p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* AI voice-over / dubbing                                             */
/* ------------------------------------------------------------------ */

/** Uses the speech voices installed in this browser (no server needed). */
export function speakSample(text: string, language: string, rate = 1): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(language.toLowerCase()));
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = voice?.lang ?? language;
  if (voice) utterance.voice = voice;
  utterance.rate = rate;
  synth.speak(utterance);
  return !!voice;
}

export function DubPanel({ dubs, voices, languages, onDub, job, sample }: { dubs: DubTrack[]; voices: { code: string; name: string; languages: string[] }[]; languages: { code: string; name: string }[]; onDub: (language: string, voice: string) => void; job: JobView | null; sample: string }) {
  const [speakNote, setSpeakNote] = useState("Uses the speech voices installed in this browser.");

  const [voice, setVoice] = useState(voices[0]?.code ?? "aria");
  const v = voices.find((x) => x.code === voice) ?? voices[0];
  const [language, setLanguage] = useState(v?.languages[0] ?? "en");
  const running = !!(job && job.type === "dub" && job.status === "running");
  return (
    <div className="space-y-4 overflow-y-auto px-4 py-3">
      <div>
        <p className="text-[13px] font-bold text-ink">AI voice-over & translation</p>
        <p className="text-[11px] text-muted">Generate a dubbed voice track in another language, timed to the speaker.</p>
      </div>
      <div className="space-y-2">
        {voices.map((x) => (
          <button key={x.code} type="button" onClick={() => (setVoice(x.code), setLanguage(x.languages[0]))} className={cn("flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition", voice === x.code ? "border-accent bg-accent-soft" : "border-line bg-surface-2/60 hover:border-line-strong")}>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-3 text-accent">
              <Mic className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-ink">{x.name}</span>
              <span className="block text-[11px] text-muted">{x.languages.map((l) => languages.find((y) => y.code === l)?.name ?? l).join(", ")}</span>
            </span>
          </button>
        ))}
      </div>
      <Select value={language} onChange={(e) => setLanguage(e.target.value)} aria-label="Dub language">
        {(v?.languages ?? []).map((l) => (
          <option key={l} value={l}>
            {languages.find((y) => y.code === l)?.name ?? l}
          </option>
        ))}
      </Select>
      {running && job && (
        <div className="space-y-2 rounded-xl border border-line bg-surface-2 p-3">
          <p className="text-xs font-semibold text-ink">{job.stage}</p>
          <Progress value={job.progress} />
          <p className="font-mono text-[11px] text-accent">{job.progress}%</p>
        </div>
      )}
      <Button variant="secondary" className="w-full" onClick={() => setSpeakNote(speakSample(sample, language) ? "Playing a line from this video." : "No voice for this language is installed in this browser, so nothing could be played.")}>
        <Play /> Hear this voice in your browser
      </Button>
      <p className="text-xs leading-relaxed text-muted">{speakNote}</p>
      <Button variant="primary" className="w-full" disabled={running} onClick={() => onDub(language, voice)}>
        <Languages /> Generate {languages.find((y) => y.code === language)?.name ?? language} voice-over
      </Button>
      {dubs.length > 0 && (
        <div>
          <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted">Voice tracks</p>
          {dubs.map((d, i) => (
            <div key={i} className="flex items-center gap-2 rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-xs">
              <Mic className="h-3.5 w-3.5 text-accent" />
              <span className="text-ink">
                {d.languageName} · {d.voice}
              </span>
              <Badge tone="success" className="ml-auto">
                {d.status}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Storyboard (simple mode timeline)                                   */
/* ------------------------------------------------------------------ */

export function Storyboard({ edl, poster, time, onSeek, selectedId, onSelect }: { edl: Edl; poster: string; time: number; onSeek: (t: number) => void; selectedId: string | null; onSelect: (id: string | null) => void }) {
  let acc = 0;
  const toast = useToast();
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-line px-3 py-1.5 text-[11px] text-muted">
        <span className="font-bold text-ink">Storyboard</span>
        <span>{edl.clips.length} clips</span>
        <span>·</span>
        <span className="text-success">−{shortDur(Math.round(edl.stats.removedSilence))} silence</span>
        <span>·</span>
        <span>{edl.captions.length} captions</span>
        <span className="ml-auto hidden sm:inline">Switch to Pro for a multi-track timeline</span>
        <button type="button" className="text-accent hover:underline sm:hidden" onClick={() => toast.push("Open on a larger screen for the Pro timeline", "info")}>
          Pro
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
        <div className="flex h-full gap-1.5 p-2" style={{ width: "max-content" }}>
          {edl.clips.map((c, i) => {
            const start = acc;
            acc += c.end - c.start;
            const active = time >= start && time < acc;
            const pos = edl.sourceDuration ? (c.start / edl.sourceDuration) * 100 : 0;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onSeek(start);
                  onSelect(c.id);
                }}
                className={cn("relative flex h-full min-w-[120px] flex-col overflow-hidden rounded-xl border text-left transition", active || selectedId === c.id ? "border-accent" : "border-line hover:border-line-strong")}
                style={{ width: Math.max(120, (c.end - c.start) * 40) }}
              >
                <div className="relative h-[56%] shrink-0 overflow-hidden bg-surface-2">
                  <img src={poster || "/img/p-vlog.jpg"} alt="" className="h-full w-full object-cover" style={{ objectPosition: `${Math.min(100, Math.max(0, pos))}% 50%` }} />
                  <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 font-mono text-[10px] text-white">{clock(c.end - c.start)}</span>
                </div>
                <div className="min-h-0 flex-1 bg-surface-2 p-2">
                  <p className="line-clamp-3 text-[11px] leading-snug text-ink">{c.label}</p>
                </div>
                {i > 0 && <span className="absolute -left-[5px] top-0 h-full w-[3px] bg-accent" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

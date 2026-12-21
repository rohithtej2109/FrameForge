"use client";

import Link from "next/link";
import { useRef, useState, type ChangeEvent } from "react";
import { Film, Image as ImageIcon, Library as LibraryIcon, Music2, Pause, Play, Search, Sparkles, Trash2, Upload, Wand2 } from "lucide-react";
import { api, authHeaders, bytes, cn, errorMessage, relTime, shortDur, withToken } from "@/lib/client";
import { Badge, Button, EmptyState, IconButton, Progress, Segmented, useToast } from "@/components/ui";
import { togglePreview } from "@/components/editor/panels";
import type { BrollAsset, MusicTrack, StyleTemplate } from "@/lib/editor-types";

interface Asset {
  id: string;
  name: string;
  type: string;
  url: string;
  sizeBytes: number;
  duration: number;
  createdAt: string;
  tags: string[];
}

type Tab = "music" | "broll" | "templates" | "uploads";

export function LibraryClient({ music, broll, templates, assets: initial }: { music: MusicTrack[]; broll: BrollAsset[]; templates: StyleTemplate[]; assets: Asset[] }) {
  const [tab, setTab] = useState<Tab>("music");
  const [q, setQ] = useState("");
  const [mood, setMood] = useState("all");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [assets, setAssets] = useState(initial);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const ql = q.trim().toLowerCase();

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setProgress(0);
    try {
      const form = new FormData();
      form.append("file", file);
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
        xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(xhr.responseText || "Upload failed")));
        xhr.onerror = () => reject(new Error("Upload failed"));
        xhr.open("POST", withToken("/api/media/upload"));
        for (const [k, v] of Object.entries(authHeaders())) xhr.setRequestHeader(k, v);
        xhr.send(form);
      });
      const res = await api<{ assets: Asset[] }>("/api/library").then((l) => ({ assets: (l.assets as Asset[]) }));
      setAssets(res.assets);
      setTab("uploads");
      toast.push("Uploaded to your library");
    } catch (e) {
      toast.push(errorMessage(e), "error");
    } finally {
      setUploading(false);
    }
  };

  const removeAsset = async (id: string) => {
    setAssets((a) => a.filter((x) => x.id !== id));
    try {
      await api(`/api/media/${id}`, { method: "DELETE" });
    } catch (e) {
      setAssets(initial);
      toast.push(errorMessage(e), "error");
    }
  };

  const moods = ["all", ...Array.from(new Set(music.map((m) => m.mood)))];
  const filteredMusic = music.filter((m) => (mood === "all" || m.mood === mood) && (!ql || `${m.title} ${m.artist} ${m.tags.join(" ")}`.toLowerCase().includes(ql)));
  const filteredBroll = broll.filter((b) => !ql || `${b.title} ${b.tags.join(" ")}`.toLowerCase().includes(ql));
  const filteredTemplates = templates.filter((t) => !ql || `${t.name} ${t.description}`.toLowerCase().includes(ql));
  const filteredAssets = assets.filter((a) => !ql || a.name.toLowerCase().includes(ql));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">Asset library</h1>
          <p className="text-sm text-muted">Royalty-free music, stock B-roll, style templates and your own uploads.</p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Segmented
            className="min-w-0 max-w-full overflow-x-auto"
            value={tab}
            onChange={setTab}
            options={[
              { value: "music", title: "Music", label: <><Music2 className="h-3.5 w-3.5" /><span className="hidden sm:inline">Music</span></> },
              { value: "broll", title: "B-roll", label: <><ImageIcon className="h-3.5 w-3.5" /><span className="hidden sm:inline">B-roll</span></> },
              { value: "templates", title: "Templates", label: <><Wand2 className="h-3.5 w-3.5" /><span className="hidden sm:inline">Templates</span></> },
              { value: "uploads", title: "My uploads", label: <><Upload className="h-3.5 w-3.5" /><span className="hidden sm:inline">My uploads</span></> },
            ]}
          />
          <Button onClick={() => inputRef.current?.click()} loading={uploading}>
            <Upload /> Upload
          </Button>
          <input ref={inputRef} type="file" accept="video/*,image/*,audio/*" className="hidden" onChange={(e: ChangeEvent<HTMLInputElement>) => void upload(e.target.files?.[0])} />
        </div>
      </div>
      {uploading && <Progress value={progress} />}
      <label className="relative block max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${tab}…`} className="h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25" />
      </label>

      {tab === "music" && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {moods.map((m) => (
              <button key={m} type="button" onClick={() => setMood(m)} className={cn("rounded-full border px-3 py-1 text-xs font-semibold capitalize transition", mood === m ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-2 hover:border-line-strong")}>
                {m}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredMusic.map((m) => (
              <div key={m.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#0e1014]" style={{ background: m.color }}>
                  <Music2 className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink">{m.title}</p>
                  <p className="truncate text-xs text-muted">
                    {m.artist} · {m.mood} · {m.bpm} BPM · {shortDur(m.duration)}
                  </p>
                </div>
                <IconButton
                  label="Preview beat"
                  onClick={() => {
                    togglePreview(m.id, (on) => setPlayingId(on ? m.id : null));
                  }}
                >
                  {playingId === m.id ? <Pause /> : <Play />}
                </IconButton>
              </div>
            ))}
          </div>
          {filteredMusic.length === 0 && <EmptyState icon={<Music2 />} title="No tracks match" />}
        </>
      )}

      {tab === "broll" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {filteredBroll.map((b) => (
            <div key={b.id} className="overflow-hidden rounded-2xl border border-line bg-surface">
              <div className="relative aspect-video bg-surface-2">
                {b.type === "image" ? <img src={b.url} alt={b.title} className="h-full w-full object-cover" loading="lazy" /> : <video src={b.url} muted loop autoPlay playsInline className="h-full w-full object-cover" />}
                <Badge className="absolute left-2 top-2 bg-black/60 text-white">{b.type}</Badge>
              </div>
              <div className="p-3">
                <p className="text-sm font-bold text-ink">{b.title}</p>
                <p className="mt-0.5 text-xs text-muted">{b.tags.join(", ")}</p>
              </div>
            </div>
          ))}
          {filteredBroll.length === 0 && <EmptyState icon={<ImageIcon />} title="No B-roll matches" />}
        </div>
      )}

      {tab === "templates" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filteredTemplates.map((t) => (
            <div key={t.id} className="flex flex-col rounded-2xl border border-line bg-surface p-4">
              <span className="mb-3 block h-1.5 w-10 rounded-full" style={{ background: t.accent }} />
              <p className="text-base font-bold capitalize text-ink">{t.name}</p>
              <p className="mt-1 flex-1 text-sm text-muted">{t.description}</p>
              <div className="mt-3 flex flex-wrap gap-1">
                <Badge>{t.pacing} pacing</Badge>
                <Badge>{t.aspect}</Badge>
                <Badge tone="accent" className="capitalize">{t.mood}</Badge>
              </div>
              <Link href={`/projects/new?template=${t.id}`} className="mt-3 text-xs font-semibold text-accent hover:underline">
                Use in a new project →
              </Link>
            </div>
          ))}
          {filteredTemplates.length === 0 && <EmptyState icon={<Sparkles />} title="No templates match" />}
        </div>
      )}

      {tab === "uploads" && (
        <>
          {assets.length === 0 ? (
            <EmptyState icon={<Upload />} title="Your uploads will live here" description="Drop videos, images or audio into the library and reuse them across projects." action={<Button variant="primary" onClick={() => inputRef.current?.click()}>Upload a file</Button>} />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {filteredAssets.map((a) => (
                <div key={a.id} className="overflow-hidden rounded-2xl border border-line bg-surface">
                  <div className="relative aspect-video bg-surface-2">
                    {a.type === "video" ? (
                      <video src={withToken(a.url)} muted playsInline className="h-full w-full object-cover" onMouseEnter={(e) => void e.currentTarget.play().catch(() => undefined)} onMouseLeave={(e) => e.currentTarget.pause()} />
                    ) : a.type === "image" ? (
                      <img src={a.url} alt={a.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-muted">
                        <Music2 className="h-8 w-8" />
                      </div>
                    )}
                    <Badge className="absolute left-2 top-2 capitalize">{a.type}</Badge>
                  </div>
                  <div className="flex items-center gap-2 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-ink">{a.name}</p>
                      <p className="text-xs text-muted">
                        {bytes(a.sizeBytes)}
                        {a.duration ? ` · ${shortDur(a.duration)}` : ""} · {relTime(a.createdAt)}
                      </p>
                    </div>
                    <IconButton label="Delete asset" onClick={() => removeAsset(a.id)}>
                      <Trash2 />
                    </IconButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <LibraryIcon className="h-3.5 w-3.5" /> All music is royalty-free for personal and commercial use. B-roll is matched to transcript topics by the edit engine.
      </p>
    </div>
  );
}

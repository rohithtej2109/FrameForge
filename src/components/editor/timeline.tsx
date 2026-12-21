"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Maximize2, Scissors, Trash2, ZoomIn, ZoomOut } from "lucide-react";
import { clock, timecode } from "@/lib/client";
import { IconButton, Kbd } from "@/components/ui";
import type { Edl } from "@/lib/types";

const GUTTER = 76;
const RULER = 26;
const TRACKS = [
  { key: "V1", label: "V1 · Video", h: 56 },
  { key: "CC", label: "Captions", h: 24 },
  { key: "BR", label: "B-roll", h: 24 },
  { key: "FX", label: "Zoom · Trans", h: 14 },
  { key: "MU", label: "Music", h: 36 },
];
const TOTAL_H = RULER + TRACKS.reduce((a, t) => a + t.h + 4, 0) + 4;

interface Props {
  edl: Edl;
  poster: string;
  time: number;
  selectedId: string | null;
  zoom: number;
  onZoom: (z: number) => void;
  onSeek: (t: number) => void;
  onSelect: (id: string | null) => void;
  onTrim: (id: string, start: number, end: number) => void;
  onSplit: () => void;
  onDelete: () => void;
}

type Drag = { type: "scrub" } | { type: "start" | "end"; id: string; offset: number; clipStart: number; clipEnd: number; min: number; max: number };

export function Timeline({ edl, poster, time, selectedId, zoom, onZoom, onSeek, onSelect, onTrim, onSplit, onDelete }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [preview, setPreview] = useState<{ id: string; start: number; end: number } | null>(null);
  const [dpr, setDpr] = useState(1);
  const [posterReady, setPosterReady] = useState(false);

  useEffect(() => {
    setDpr(Math.min(2, window.devicePixelRatio || 1));
    let current = true;
    setPosterReady(false);
    const img = new Image();
    img.src = poster || "/img/p-vlog.jpg";
    img.onload = () => {
      if (!current) return;
      imgRef.current = img;
      setPosterReady(true); // triggers a redraw so filmstrip thumbnails show immediately
    };
    return () => {
      current = false;
    };
  }, [poster]);

  const duration = Math.max(0.5, edl.duration);
  const width = GUTTER + duration * zoom + 80;
  const clips = preview ? edl.clips.map((c) => (c.id === preview.id ? { ...c, start: preview.start, end: preview.end } : c)) : edl.clips;
  const offsets: number[] = [];
  {
    let acc = 0;
    for (const c of clips) {
      offsets.push(acc);
      acc += c.end - c.start;
    }
  }
  const x = (t: number) => GUTTER + t * zoom;
  const clampT = (t: number) => Math.max(0, Math.min(duration, t));

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const cs = getComputedStyle(document.documentElement);
    const v = (k: string) => cs.getPropertyValue(k).trim();
    const col = { bg: v("--surface"), bg2: v("--surface-2"), line: v("--line"), lineS: v("--line-strong"), muted: v("--muted"), accent: v("--accent"), info: v("--info"), warning: v("--warning"), ink: v("--ink") };
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(TOTAL_H * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${TOTAL_H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = col.bg;
    ctx.fillRect(0, 0, width, TOTAL_H);

    /* ruler */
    ctx.fillStyle = col.bg2;
    ctx.fillRect(0, 0, width, RULER);
    const step = zoom >= 160 ? 1 : zoom >= 60 ? 5 : zoom >= 30 ? 10 : 30;
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textBaseline = "top";
    for (let t = 0; t <= duration + step; t += step) {
      const px = x(t);
      ctx.fillStyle = col.lineS;
      ctx.fillRect(px, RULER - 7, 1, 7);
      ctx.fillStyle = col.muted;
      ctx.fillText(clock(t), px + 3, 6);
    }
    /* track rows */
    let y = RULER;
    for (const tr of TRACKS) {
      ctx.fillStyle = col.bg2;
      ctx.fillRect(0, y, width, tr.h);
      ctx.fillStyle = col.line;
      ctx.fillRect(0, y + tr.h + 3, width, 1);
      y += tr.h + 4;
    }
    const trackY = (key: string) => {
      let acc = RULER;
      for (const tr of TRACKS) {
        if (tr.key === key) return acc;
        acc += tr.h + 4;
      }
      return RULER;
    };
    /* end of timeline */
    ctx.fillStyle = col.bg;
    ctx.fillRect(x(duration), RULER, width, TOTAL_H);

    /* music waveform */
    const my = trackY("MU");
    if (edl.music.id) {
      ctx.beginPath();
      ctx.moveTo(x(0), my + TRACKS[4].h / 2);
      for (let px = x(0); px <= x(duration); px += 2) {
        const t = (px - GUTTER) / zoom;
        const a = Math.sin(t * 11.3) * 0.45 + Math.sin(t * 3.1) * 0.35 + Math.sin(t * 0.9) * 0.2;
        ctx.lineTo(px, my + TRACKS[4].h / 2 + a * TRACKS[4].h * 0.42);
      }
      ctx.lineTo(x(duration), my + TRACKS[4].h / 2);
      ctx.strokeStyle = "rgba(127,209,255,0.9)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.font = '700 10px "Manrope Variable", sans-serif';
      ctx.fillStyle = "rgba(127,209,255,1)";
      ctx.fillText(`${edl.music.title} · ${edl.music.bpm} BPM${edl.music.duck ? " · ducks under speech" : ""}`, x(0) + 6, my + 3);
    } else {
      ctx.font = '600 10px "Manrope Variable", sans-serif';
      ctx.fillStyle = col.muted;
      ctx.fillText("No music", x(0) + 6, my + TRACKS[4].h / 2 - 5);
    }

    /* B-roll */
    const by = trackY("BR");
    for (const b of edl.broll) {
      const x0 = x(b.at);
      const w = Math.max(8, b.duration * zoom);
      ctx.fillStyle = "rgba(255,138,61,0.22)";
      ctx.fillRect(x0, by + 3, w, TRACKS[2].h - 6);
      ctx.strokeStyle = "rgba(255,138,61,0.6)";
      ctx.strokeRect(x0 + 0.5, by + 3.5, w - 1, TRACKS[2].h - 7);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, by + 3, w, TRACKS[2].h - 6);
      ctx.clip();
      ctx.font = '700 10px "Manrope Variable", sans-serif';
      ctx.fillStyle = col.ink;
      ctx.fillText(b.title, x0 + 5, by + 8);
      ctx.restore();
    }

    /* captions */
    const cy = trackY("CC");
    for (const c of edl.captions) {
      const x0 = x(c.start);
      const w = Math.max(4, (c.end - c.start) * zoom);
      ctx.fillStyle = "rgba(127,209,255,0.18)";
      ctx.fillRect(x0, cy + 3, w, TRACKS[1].h - 6);
      ctx.strokeStyle = "rgba(127,209,255,0.45)";
      ctx.strokeRect(x0 + 0.5, cy + 3.5, w - 1, TRACKS[1].h - 7);
      if (w > 24) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, cy + 3, w, TRACKS[1].h - 6);
        ctx.clip();
        ctx.font = '600 10px "Manrope Variable", sans-serif';
        ctx.fillStyle = col.ink;
        ctx.fillText(c.text, x0 + 5, cy + 8);
        ctx.restore();
      }
    }

    /* FX markers */
    const fy = trackY("FX");
    for (const z of edl.zooms) {
      const px = x(z.at);
      ctx.fillStyle = col.accent;
      ctx.beginPath();
      ctx.moveTo(px, fy + 2);
      ctx.lineTo(px - 5, fy + TRACKS[3].h - 1);
      ctx.lineTo(px + 5, fy + TRACKS[3].h - 1);
      ctx.closePath();
      ctx.fill();
    }
    for (const t of edl.transitions) {
      if (t.type === "cut") continue;
      const px = x(t.at);
      ctx.fillStyle = t.type === "dissolve" ? col.info : col.warning;
      ctx.beginPath();
      ctx.arc(px, fy + TRACKS[3].h / 2, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    /* video clips */
    const vy = trackY("V1");
    const img = imgRef.current;
    clips.forEach((clip, i) => {
      const x0 = x(offsets[i]);
      const w = (clip.end - clip.start) * zoom;
      const x1 = x0 + w;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, vy + 2, w, TRACKS[0].h - 4);
      ctx.clip();
      if (img && img.width && zoom >= 24) {
        const seg = 40;
        for (let px = x0; px < x1; px += seg) {
          const srcT = clip.start + (px - x0) / zoom;
          const sw = Math.max(1, ((seg + 1) / zoom / edl.sourceDuration) * img.width);
          const sx = Math.min(img.width - sw, Math.max(0, (srcT / edl.sourceDuration) * img.width));
          ctx.drawImage(img, sx, 0, sw, img.height, px, vy + 2, seg + 1, TRACKS[0].h - 4);
        }
      } else {
        ctx.fillStyle = col.bg2;
        ctx.fillRect(x0, vy + 2, w, TRACKS[0].h - 4);
      }
      ctx.fillStyle = "rgba(0,0,0,0.38)";
      ctx.fillRect(x0, vy + 2, w, TRACKS[0].h - 4);
      ctx.restore();
      const sel = selectedId === clip.id;
      ctx.strokeStyle = sel ? col.accent : col.lineS;
      ctx.lineWidth = sel ? 2 : 1;
      ctx.strokeRect(x0 + 0.5, vy + 2.5, Math.max(1, w - 1), TRACKS[0].h - 5);
      if (sel) {
        ctx.fillStyle = col.accent;
        ctx.fillRect(x0, vy + 2, 6, TRACKS[0].h - 4);
        ctx.fillRect(x1 - 6, vy + 2, 6, TRACKS[0].h - 4);
      }
      if (i > 0) {
        ctx.fillStyle = col.accent;
        ctx.fillRect(x0 - 1, vy, 2, TRACKS[0].h);
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0 + 4, vy + 2, Math.max(0, w - 8), TRACKS[0].h - 4);
      ctx.clip();
      ctx.font = '700 11px "Manrope Variable", sans-serif';
      ctx.fillStyle = "#fff";
      ctx.shadowColor = "rgba(0,0,0,0.9)";
      ctx.shadowBlur = 4;
      ctx.fillText(clip.label, x0 + 10, vy + 9);
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillText(`${clock(clip.end - clip.start)} · ${clip.reasons[0] ?? "clip"}`, x0 + 10, vy + TRACKS[0].h - 16);
      ctx.restore();
    });

    /* playhead */
    const px = x(clampT(time));
    ctx.fillStyle = col.accent;
    ctx.fillRect(px - 1, 0, 2, TOTAL_H);
    ctx.beginPath();
    ctx.moveTo(px - 6, 0);
    ctx.lineTo(px + 6, 0);
    ctx.lineTo(px + 6, 8);
    ctx.lineTo(px, 14);
    ctx.lineTo(px - 6, 8);
    ctx.closePath();
    ctx.fill();
  }, [clips, offsets.join(","), time, zoom, selectedId, edl, width, dpr, duration, posterReady]);

  useEffect(() => {
    draw();
  }, [draw]);

  const locate = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    return { px, py, t: (px - GUTTER) / zoom };
  };

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const { px, py, t } = locate(e);
    if (px < GUTTER) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (py <= RULER) {
      dragRef.current = { type: "scrub" };
      onSeek(clampT(t));
      return;
    }
    if (py <= RULER + TRACKS[0].h + 4) {
      for (let i = 0; i < clips.length; i++) {
        const c = clips[i];
        if (t >= offsets[i] && t <= offsets[i] + (c.end - c.start)) {
          const x0 = x(offsets[i]);
          const x1 = x(offsets[i] + (c.end - c.start));
          const prev = clips[i - 1];
          const next = clips[i + 1];
          if (Math.abs(px - x0) <= 7) {
            dragRef.current = { type: "start", id: c.id, offset: offsets[i], clipStart: c.start, clipEnd: c.end, min: prev ? prev.end : 0, max: c.end - 0.2 };
            return;
          }
          if (Math.abs(px - x1) <= 7) {
            dragRef.current = { type: "end", id: c.id, offset: offsets[i], clipStart: c.start, clipEnd: c.end, min: c.start + 0.2, max: next ? next.start : edl.sourceDuration };
            return;
          }
          onSelect(c.id);
          dragRef.current = { type: "scrub" };
          onSeek(clampT(t));
          return;
        }
      }
    }
    onSelect(null);
    dragRef.current = { type: "scrub" };
    onSeek(clampT(t));
  };

  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const { px, py, t } = locate(e);
    const d = dragRef.current;
    if (!d) {
      let cursor = py <= RULER ? "col-resize" : "default";
      if (py > RULER && py <= RULER + TRACKS[0].h + 4) {
        for (let i = 0; i < clips.length; i++) {
          const x0 = x(offsets[i]);
          const x1 = x(offsets[i] + (clips[i].end - clips[i].start));
          if (Math.abs(px - x0) <= 7 || Math.abs(px - x1) <= 7) cursor = "ew-resize";
        }
      }
      e.currentTarget.style.cursor = cursor;
      return;
    }
    if (d.type === "scrub") {
      onSeek(clampT(t));
      return;
    }
    const src = d.clipStart + (t - d.offset);
    const val = Math.max(d.min, Math.min(d.max, src));
    setPreview(d.type === "start" ? { id: d.id, start: Math.round(val * 1000) / 1000, end: d.clipEnd } : { id: d.id, start: d.clipStart, end: Math.round(val * 1000) / 1000 });
  };

  const onUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (d && d.type !== "scrub" && preview) onTrim(preview.id, preview.start, preview.end);
    setPreview(null);
  };

  const fit = () => {
    const w = (wrapRef.current?.clientWidth ?? 800) - GUTTER - 24;
    onZoom(Math.max(20, Math.min(240, w / duration)));
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-line px-2 py-1.5">
        <IconButton label="Zoom out" tipPos="top" onClick={() => onZoom(Math.max(20, zoom / 1.4))}>
          <ZoomOut />
        </IconButton>
        <IconButton label="Zoom in" tipPos="top" onClick={() => onZoom(Math.min(240, zoom * 1.4))}>
          <ZoomIn />
        </IconButton>
        <IconButton label="Fit timeline" tipPos="top" onClick={fit}>
          <Maximize2 />
        </IconButton>
        <span className="mx-1 h-5 w-px bg-line" />
        <IconButton label="Split at playhead (S)" tipPos="top" onClick={onSplit}>
          <Scissors />
        </IconButton>
        <IconButton label="Delete selected clip (⌫)" tipPos="top" onClick={onDelete} disabled={!selectedId}>
          <Trash2 />
        </IconButton>
        <span className="ml-auto hidden items-center gap-2 text-[11px] text-muted md:flex">
          <span>Drag clip edges to trim</span>
          <span className="text-line-strong">·</span>
          <span>
            <Kbd>Space</Kbd> play
          </span>
          <span>
            <Kbd>S</Kbd> split
          </span>
          <span>
            <Kbd>⌘Z</Kbd> undo
          </span>
        </span>
        <span className="ml-3 font-mono text-xs tabular text-accent">{timecode(time)}</span>
      </div>
      <div ref={wrapRef} className="relative min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
        <div style={{ width }} className="relative">
          <canvas ref={canvasRef} className="block touch-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
        </div>
        <div className="pointer-events-none absolute left-0 top-0 z-10 border-r border-line bg-surface" style={{ width: GUTTER, height: TOTAL_H }}>
          <div className="border-b border-line" style={{ height: RULER }} />
          {TRACKS.map((tr) => (
            <div key={tr.key} className="flex items-center bg-surface-2 px-2 text-[10px] font-bold text-muted" style={{ height: tr.h, marginTop: 4, borderBottom: "1px solid var(--line)" }}>
              <span className="truncate">{tr.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

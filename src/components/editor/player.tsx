"use client";

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Pause, Play, SkipBack, Volume2, VolumeX, ZoomIn } from "lucide-react";
import { cn, timecode, withToken } from "@/lib/client";
import { faceAt, tlToSource, zoomAt, getLookSafe } from "@/lib/player-util";
import { IconButton, Segmented } from "@/components/ui";
import type { Aspect, Edl, FaceTrack } from "@/lib/types";
import { ASPECTS } from "@/lib/library";

export interface PlayerHandle {
  exportWebm: (onProgress: (p: number) => void) => Promise<{ blob: Blob; ext: string } | null>;
  capturing: () => boolean;
}

interface Props {
  edl: Edl;
  faces: FaceTrack[];
  sourceUrl: string;
  poster: string;
  time: number;
  playing: boolean;
  muted: boolean;
  aspect: Aspect;
  onAspect: (a: Aspect) => void;
  onTime: (t: number) => void;
  onPlaying: (p: boolean) => void;
  onMute: (m: boolean) => void;
  dub?: { language: string } | null;
}

function ratio(a: Aspect): number {
  return a === "9:16" ? 9 / 16 : a === "1:1" ? 1 : a === "4:5" ? 4 / 5 : 16 / 9;
}

const FONT: Record<Edl["captionStyle"]["font"], string> = {
  bold: '"Manrope Variable", system-ui, sans-serif',
  clean: '"Manrope Variable", system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: '"JetBrains Mono", ui-monospace, monospace',
};

export const Player = forwardRef<PlayerHandle, Props>(function Player({ edl, faces, sourceUrl, poster, time, playing, muted, aspect, onAspect, onTime, onPlaying, onMute, dub }, ref) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const musicRef = useRef<HTMLAudioElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef(time);
  const [stage, setStage] = useState({ w: 640, h: 360 });
  const [srcSize, setSrcSize] = useState({ w: 1920, h: 1080 });
  const [ready, setReady] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [exporting, setExporting] = useState(false);
  timeRef.current = time;

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) setStage({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* playback clock */
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const next = timeRef.current + dt;
      if (next >= edl.duration) {
        onTime(edl.duration);
        onPlaying(false);
        return;
      }
      onTime(next);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, edl.duration, onTime, onPlaying]);

  /* keep the <video> in sync with the timeline (source time, modulo clip length for short proxies) */
  const source = useMemo(() => tlToSource(edl, time).source, [edl, time]);
  const videoSrc = useMemo(() => withToken(sourceUrl), [sourceUrl]);
  // Sample clips also exist as WebM. The MP4 is offered first (best quality in every
  // mainstream browser); the WebM copy is only used by browsers that cannot decode MP4.
  const webmSrc = useMemo(() => (sourceUrl.startsWith("/api/media/file/seed/") && sourceUrl.endsWith(".mp4") ? withToken(sourceUrl.replace(/\.mp4$/, ".webm")) : null), [sourceUrl]);
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !ready || exporting) return;
    const vd = v.duration && isFinite(v.duration) ? v.duration : edl.sourceDuration;
    const target = vd > 0 ? source % vd : source;
    const drift = Math.abs(v.currentTime - target);
    if (drift > (playing ? 0.35 : 0.05)) v.currentTime = target;
  }, [source, ready, playing, edl.sourceDuration, exporting]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || exporting) return;
    v.muted = muted;
    if (playing) v.play().catch(() => undefined);
    else v.pause();
  }, [playing, muted, exporting]);

  /* visual layout: cover-fit source into the stage, follow the speaker, apply zoom + grade */
  const srcAR = srcSize.w / srcSize.h;
  const stageAR = stage.w / Math.max(1, stage.h);
  const elW = Math.max(stage.w, stage.h * srcAR);
  const elH = elW / srcAR;
  const tracking = edl.features.tracking || edl.features.reel;
  const face = faceAt({ faces }, source);
  const slackX = Math.max(0, elW - stage.w);
  const slackY = Math.max(0, elH - stage.h);
  const tx = tracking ? Math.max(-slackX, Math.min(0, -(face.x - 0.5) * slackX)) : -slackX / 2;
  const ty = tracking ? Math.max(-slackY, Math.min(0, -(face.y - 0.5) * slackY)) : -slackY / 2;
  const zoom = edl.features.zooms ? zoomAt(edl, time) : 1;
  const look = getLookSafe(edl.color.look);
  const mediaStyle = {
    width: elW,
    height: elH,
    left: tx,
    top: ty,
    transform: `scale(${zoom})`,
    filter: edl.features.color ? look.filter : undefined,
  };
  const bgRemoval = edl.background.remove;

  /* captions */
  const cue = useMemo(() => edl.captions.find((c) => time >= c.start && time < c.end) ?? null, [edl.captions, time]);
  const musicSrc = edl.features.music && edl.music.id ? `/music/${edl.music.id}.mp3` : null;

  /* background music: plays with the timeline and ducks under speech */
  useEffect(() => {
    const a = musicRef.current;
    if (!a || !musicSrc) return;
    const speaking = !!cue && edl.music.duck;
    const level = playing && !muted ? edl.music.volume * (speaking ? 0.22 : 1) : 0;
    a.volume = Math.max(0, Math.min(1, level));
    if (!playing || muted || edl.music.volume <= 0) {
      a.pause();
      return;
    }
    if (isFinite(a.duration) && a.duration > 0 && Math.abs(a.currentTime - (time % a.duration)) > 0.4) a.currentTime = time % a.duration;
    if (a.paused) a.play().catch(() => undefined);
  }, [musicSrc, playing, muted, time, cue, edl.music.volume, edl.music.duck]);

  /* voice-over: speaks each caption with a voice installed in this browser, when one exists for the language */
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    if (!dub || !playing || muted || !cue || !("SpeechSynthesisUtterance" in window)) return;
    const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(dub.language.toLowerCase()));
    const utterance = new SpeechSynthesisUtterance(cue.text);
    utterance.lang = voice?.lang ?? dub.language;
    if (voice) utterance.voice = voice;
    utterance.rate = 1.05;
    synth.speak(utterance);
    return () => synth.cancel();
  }, [dub, playing, muted, cue]);
  const cs = edl.captionStyle;
  const sizePx = Math.round(stage.w * (cs.size === "lg" ? 0.052 : cs.size === "sm" ? 0.026 : 0.036));
  const capStyle = {
    color: cs.color,
    fontSize: sizePx,
    fontFamily: FONT[cs.font],
    fontWeight: cs.font === "bold" ? 800 : cs.font === "serif" ? 500 : 600,
  } as const;
  const animClass = cs.animation === "pop" ? "cap-pop" : cs.animation === "slide" ? "cap-slide" : cs.animation === "none" ? "" : cs.animation === "karaoke" ? "cap-karaoke" : "cap-fade";
  const posClass = cs.position === "center" ? "top-1/2 -translate-y-1/2" : cs.position === "top" ? "top-[8%]" : "bottom-[9%]";
  const bgClass = cs.bg === "pill" ? "bg-black/65 rounded-full px-4 py-1.5" : cs.bg === "box" ? "bg-black/70 rounded-lg px-3 py-1.5" : "px-1 [text-shadow:0_2px_10px_rgba(0,0,0,.9)]";
  const currentWord = cue && cs.bg === "karaoke" ? cue.words.findIndex((w) => time >= w.start && time < w.end) : -1;

  /* ---- in-browser quick export (canvas + MediaRecorder) ---- */
  const exportWebm = async (onProgress: (p: number) => void) => {
    const v = videoRef.current;
    if (!v || videoError || typeof MediaRecorder === "undefined") return null;
    setExporting(true);
    try {
      const W = aspect === "9:16" ? 720 : 1280;
      const H = Math.round(W / ratio(aspect));
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      const stream = canvas.captureStream(30);
      const audio = (v as unknown as { captureStream?: () => MediaStream }).captureStream?.();
      audio?.getAudioTracks().forEach((t) => stream.addTrack(t));
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus") ? "video/webm;codecs=vp9,opus" : "video/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const stopped = new Promise<void>((resolve) => (rec.onstop = () => resolve()));
      v.muted = true;
      v.loop = true;
      await v.play().catch(() => undefined);
      rec.start(250);
      const start = performance.now();
      await new Promise<void>((resolve) => {
        const frame = () => {
          const t = (performance.now() - start) / 1000;
          if (t >= edl.duration) {
            resolve();
            return;
          }
          onProgress((t / edl.duration) * 100);
          const { source: src } = tlToSource(edl, t);
          const vd = v.duration && isFinite(v.duration) ? v.duration : edl.sourceDuration;
          if (vd > 0 && Math.abs(v.currentTime - (src % vd)) > 0.35) v.currentTime = src % vd;
          const z = edl.features.zooms ? zoomAt(edl, t) : 1;
          const ar = (v.videoWidth || 16) / (v.videoHeight || 9);
          const cw = Math.max(W, H * ar);
          const ch = cw / ar;
          const f = faceAt({ faces }, src);
          const sx = Math.max(0, cw - W);
          const sy = Math.max(0, ch - H);
          const ox = tracking ? Math.max(-sx, Math.min(0, -(f.x - 0.5) * sx)) : -sx / 2;
          const oy = tracking ? Math.max(-sy, Math.min(0, -(f.y - 0.5) * sy)) : -sy / 2;
          ctx.save();
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, W, H);
          ctx.filter = edl.features.color ? look.filter : "none";
          ctx.translate(W / 2 + ox + (tracking ? 0 : 0), H / 2 + oy);
          ctx.scale(z, z);
          ctx.drawImage(v, -cw / 2, -ch / 2, cw, ch);
          ctx.restore();
          const c = edl.captions.find((x) => t >= x.start && t < x.end);
          if (c && edl.features.captions) {
            ctx.font = `${capStyle.fontWeight} ${Math.round(W * 0.04)}px ${capStyle.fontFamily}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = cs.bg === "none" ? "rgba(0,0,0,0)" : "rgba(0,0,0,0.7)";
            const tw = ctx.measureText(c.text).width + 48;
            const y = cs.position === "center" ? H / 2 : cs.position === "top" ? H * 0.1 : H * 0.9;
            if (cs.bg !== "none") {
              ctx.beginPath();
              ctx.roundRect(W / 2 - tw / 2, y - 34, tw, 68, cs.bg === "pill" ? 34 : 12);
              ctx.fill();
            }
            ctx.fillStyle = cs.color;
            ctx.fillText(c.text, W / 2, y, W - 80);
          }
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      });
      rec.stop();
      await stopped;
      v.pause();
      v.currentTime = 0;
      const blob = new Blob(chunks, { type: "video/webm" });
      return blob.size ? { blob, ext: "webm" } : null;
    } finally {
      setExporting(false);
      v.muted = muted;
    }
  };
  useImperativeHandle(ref, () => ({ exportWebm, capturing: () => exporting }), [exportWebm, exporting]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 px-1 pb-2">
        <span className="text-xs font-semibold text-muted">Preview</span>
        <div className="flex items-center gap-2">
          <span className="hidden rounded bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted sm:inline">proxy · 480p</span>
          <Segmented
            size="sm"
            value={aspect}
            onChange={onAspect}
            options={ASPECTS.map((a) => ({ value: a, label: a }))}
          />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-line bg-[#08090b] p-3">
        <div ref={stageRef} className="relative max-h-full overflow-hidden rounded-lg bg-black shadow-2xl" style={{ aspectRatio: String(ratio(aspect)), width: aspect === "9:16" ? "auto" : "100%", height: aspect === "9:16" ? "100%" : undefined, maxHeight: "100%" }}>
          {bgRemoval && (
            <div className="absolute inset-0">
              {edl.background.replacement === "studio" ? (
                <div className="h-full w-full bg-[radial-gradient(circle_at_30%_30%,#3b4a63,#151a22_70%)]" />
              ) : edl.background.replacement.startsWith("color:") ? (
                <div className="h-full w-full" style={{ background: edl.background.replacement.slice(6) }} />
              ) : (
                <img src={poster || "/img/p-vlog.jpg"} alt="" className="h-full w-full scale-110 object-cover blur-2xl brightness-[.55]" />
              )}
            </div>
          )}
          <div className="absolute inset-0" style={mediaStyle}>
            {/* Poster sits underneath so the stage never shows an empty black frame while
                the proxy loads, seeks, or cannot be decoded by this browser. */}
            <img src={poster || "/img/p-vlog.jpg"} alt="" className="absolute inset-0 h-full w-full object-cover" onLoad={(e) => setSrcSize({ w: e.currentTarget.naturalWidth || 1920, h: e.currentTarget.naturalHeight || 1080 })} />
            {sourceUrl && !videoError && (
              <video
                ref={videoRef}
                muted
                loop
                playsInline
                preload="auto"
                onLoadedMetadata={(e) => setSrcSize({ w: e.currentTarget.videoWidth || 1920, h: e.currentTarget.videoHeight || 1080 })}
                onCanPlay={() => setReady(true)}
                onError={(e) => {
                  // With several <source> formats, a failure of the FIRST format is reported
                  // through this handler too while the next one is still being tried.
                  // Only an error on the video element itself means every format failed.
                  if (!e.currentTarget.error) return;
                  setVideoError(true);
                  setReady(false);
                }}
                className={cn("absolute inset-0 h-full w-full object-fill transition-opacity duration-300", ready ? "opacity-100" : "opacity-0")}
              >
                <source src={videoSrc} type="video/mp4" />
                {webmSrc && <source src={webmSrc} type="video/webm" />}
              </video>
            )}
          </div>
          {bgRemoval && <div className="pointer-events-none absolute inset-0" style={{ background: "transparent", boxShadow: "inset 0 0 120px 60px rgba(0,0,0,0.35)" }} />}
          {musicSrc && <audio ref={musicRef} src={musicSrc} loop preload="auto" />}
          {edl.features.captions && cue && (
            <div key={cue.id} className={cn("pointer-events-none absolute inset-x-0 flex justify-center px-3", posClass)}>
              <p className={cn("max-w-[92%] text-center leading-tight", animClass, bgClass)} style={capStyle} data-testid="caption">
                {cs.bg === "karaoke"
                  ? cue.words.map((w, i) => (
                      <span key={i} className="transition-colors duration-150" style={{ color: i <= currentWord ? "var(--accent)" : cs.color, opacity: i <= currentWord ? 1 : 0.55 }}>
                        {w.text}{" "}
                      </span>
                    ))
                  : cue.text}
              </p>
            </div>
          )}
          {tracking && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-[46%] w-[58%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-dashed border-accent/50">
              <span className="absolute -top-5 left-1/2 -translate-x-1/2 rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold text-accent-ink">tracking</span>
            </div>
          )}
          {zoom > 1.01 && (
            <span className="pointer-events-none absolute right-2 top-2 flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
              <ZoomIn className="h-3 w-3" /> {zoom.toFixed(2)}×
            </span>
          )}
          {exporting && <span className="absolute left-2 top-2 rounded bg-danger px-1.5 py-0.5 text-[10px] font-bold text-white">REC</span>}
        </div>
      </div>
      <div className="flex items-center gap-1 pt-2">
        <IconButton label="Back to start" tipPos="bottom" onClick={() => onTime(0)}>
          <SkipBack />
        </IconButton>
        <button
          type="button"
          onClick={() => onPlaying(!playing)}
          aria-label={playing ? "Pause" : "Play"}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-accent-ink shadow-[0_8px_24px_-8px_rgba(255,138,61,0.8)] transition hover:brightness-110 active:scale-95"
        >
          {playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
        </button>
        <IconButton label={muted ? "Unmute" : "Mute"} tipPos="bottom" onClick={() => onMute(!muted)}>
          {muted ? <VolumeX /> : <Volume2 />}
        </IconButton>
        <span className="ml-2 font-mono text-[13px] tabular text-ink-2">
          <span className="text-accent">{timecode(time)}</span>
          <span className="text-muted"> / {timecode(edl.duration)}</span>
        </span>
        <span className="ml-auto hidden text-[11px] text-muted sm:inline">{edl.clips.length} clips · {edl.captions.length} captions</span>
      </div>
    </div>
  );
});

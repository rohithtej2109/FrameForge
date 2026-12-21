import { spawn, spawnSync } from "child_process";
import fs from "fs/promises";
import { existsSync, accessSync, chmodSync, constants } from "fs";
import path from "path";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { exportsTable, projects } from "@/db/schema";
import type { Edl } from "./types";
import { faceAt, zoomAt } from "./pipeline";
import { UPLOAD_ROOT } from "./uploads";

/** Self-contained ffmpeg stored with the project so rendering works in any environment. */
export const FFMPEG = path.join(process.cwd(), "bin", "ffmpeg");
export const RENDER_DIR = path.join(process.cwd(), ".data", "exports");
const MUSIC_DIR = path.join(process.cwd(), "public", "music");
const FONT_DIR = path.join(process.cwd(), "public", "fonts");

export function rendererAvailable(): boolean {
  if (!existsSync(FFMPEG)) return false;
  try {
    accessSync(FFMPEG, constants.X_OK);
    return true;
  } catch {
    // File permissions are not always preserved when a preview is rebuilt. The renderer
    // ships with the app, so restore the executable bit instead of silently falling back.
    try {
      chmodSync(FFMPEG, 0o755);
      accessSync(FFMPEG, constants.X_OK);
      return true;
    } catch {
      return false;
    }
  }
}

export function exportFilePath(id: string): string {
  return path.join(RENDER_DIR, `${id}.mp4`);
}

/* ---------------- low level helpers ---------------- */

function run(args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG, ["-hide_banner", "-nostdin", "-v", "error", ...args], { cwd });
    let err = "";
    child.stderr.on("data", (d) => (err += d.toString()));
    child.on("error", (e) => reject(new Error(`Could not start the video renderer: ${e.message}`)));
    child.on("close", (code) => {
      if (code === 0) return resolve();
      const last = err.trim().split("\n").filter(Boolean).pop();
      reject(new Error(last || `The video renderer exited with code ${code}.`));
    });
  });
}

function probe(file: string): { duration: number; width: number; height: number } {
  const info = spawnSync(FFMPEG, ["-hide_banner", "-i", file], { encoding: "utf8" });
  const text = `${info.stdout ?? ""}${info.stderr ?? ""}`;
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(text);
  const v = /Video:.*?(\d{2,5})x(\d{2,5})/.exec(text);
  return {
    duration: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0,
    width: v ? +v[1] : 0,
    height: v ? +v[2] : 0,
  };
}

function localMedia(url: string): string | null {
  const prefix = "/api/media/file/";
  if (!url.startsWith(prefix)) return null;
  const rel = decodeURIComponent(url.slice(prefix.length).split("?")[0]);
  if (!/^[\w./-]+$/.test(rel) || rel.includes("..")) return null;
  const full = path.join(UPLOAD_ROOT, rel);
  return existsSync(full) ? full : null;
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function outputSize(aspect: string): [number, number] {
  if (aspect === "9:16") return [720, 1280];
  if (aspect === "1:1") return [960, 960];
  if (aspect === "4:5") return [864, 1080];
  return [1280, 720];
}

/** Approximates each colour look of the preview with ffmpeg filters. */
const LOOK_FILTERS: Record<string, string> = {
  Natural: "eq=contrast=1.04:brightness=0.01:saturation=1.02",
  "Teal & Orange": "eq=contrast=1.12:saturation=1.08,colorbalance=rs=0.05:bs=0.08:bm=0.03,hue=h=-4",
  "Golden Hour": "eq=brightness=0.03:contrast=1.05:saturation=1.1,colorbalance=rs=0.1:gs=0.03:bs=-0.06",
  "Cool Blue": "eq=contrast=1.08:saturation=0.95,colorbalance=bs=0.08:rs=-0.04,hue=h=3",
  Vibrant: "eq=contrast=1.15:saturation=1.3:brightness=0.015",
  "Soft Pastel": "eq=brightness=0.05:contrast=0.95:saturation=0.9",
  Noir: "hue=s=0,eq=contrast=1.25:brightness=-0.01",
  "Studio Dim": "eq=contrast=1.1:brightness=-0.01:saturation=1.05,colorbalance=bs=0.04",
  "Clean Broadcast": "eq=brightness=0.02:contrast=1.06:saturation=1.05",
};

/* ---------------- captions ---------------- */

function assColor(hex: string, alpha = "00"): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `&H${alpha}FFFFFF`;
  const n = m[1];
  return `&H${alpha}${n.slice(4, 6)}${n.slice(2, 4)}${n.slice(0, 2)}`.toUpperCase();
}

const assTime = (t: number) => {
  const s = Math.max(0, t);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${sec.toFixed(2).padStart(5, "0")}`;
};

const esc = (text: string) => text.replace(/\\/g, "\\\\").replace(/\{/g, "\\{").replace(/\}/g, "\\}").replace(/\n/g, "\\N").replace(/,/g, "\\,");

/** Picks a font that contains the script of the line (Latin, Tamil, Devanagari). */
function fontFor(text: string): string {
  if (/[\u0b80-\u0bff]/.test(text)) return "Noto Sans Tamil";
  if (/[\u0900-\u097f]/.test(text)) return "Noto Sans Devanagari";
  return "Noto Sans";
}

function buildAss(edl: Edl, W: number, H: number, from: number, to: number): string | null {
  if (!edl.features.captions) return null;
  const cues = edl.captions.filter((c) => c.end > from + 0.02 && c.start < to - 0.02);
  if (!cues.length) return null;
  const cs = edl.captionStyle;
  const size = Math.round(H * (cs.size === "lg" ? 0.05 : cs.size === "sm" ? 0.027 : 0.037));
  const box = cs.bg === "box" || cs.bg === "pill";
  const karaoke = cs.bg === "karaoke";
  const align = cs.position === "center" ? 5 : cs.position === "top" ? 8 : 2;
  const marginV = Math.round(H * (cs.position === "top" ? 0.1 : 0.11));
  const primary = karaoke ? "&H003D8AFF" : assColor(cs.color);
  const secondary = karaoke ? assColor(cs.color === "#FFFFFF" ? "#FFFFFF" : cs.color, karaoke ? "80" : "80") : primary;
  const header =
    "[Script Info]\nScriptType: v4.00+\n" +
    `PlayResX: ${W}\nPlayResY: ${H}\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n` +
    "[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n" +
    `Style: Talk,Noto Sans,${size},${primary},${secondary},&H00151515,${box ? "&H48000000" : "&H80000000"},${cs.font === "bold" ? -1 : cs.font === "serif" ? 0 : 0},0,0,0,100,100,${cs.font === "serif" ? 0 : 0.5},0,${box ? 3 : 1},${box ? Math.round(size * 0.3) : Math.round(size * 0.09)},${box ? 0 : Math.round(size * 0.05)},${align},${Math.round(W * 0.05)},${Math.round(W * 0.05)},${marginV},1\n\n` +
    "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";
  const lines = cues.map((c) => {
    const start = Math.max(from, c.start) - from;
    const end = Math.min(to, c.end) - from;
    const font = fontFor(c.text);
    const override = `{${font === "Noto Sans" ? "" : `\\fn${font}`}${cs.font === "serif" ? "\\fnNoto Serif" : ""}}`.replace("{}", "");
    let text: string;
    if (karaoke && c.words.length > 1) {
      text = c.words
        .map((w) => {
          const a = clamp(w.start, from, to) - from;
          const b = clamp(w.end, from, to) - from;
          return `{\\k${Math.max(1, Math.round((b - a) * 100))}}${esc(w.text)}`;
        })
        .join(" ");
    } else {
      text = esc(c.text);
    }
    return `Dialogue: 0,${assTime(start)},${assTime(Math.max(start + 0.2, end))},Talk,,0,0,0,,${override}${text}`;
  });
  return header + lines.join("\n") + "\n";
}

/* ---------------- main render ---------------- */

/**
 * Renders an export to a real MP4 with ffmpeg: cuts, framing with speaker
 * tracking, punch-in zooms, colour look, burned-in captions and music that
 * ducks under speech. Dissolves are rendered as cuts.
 */
export async function renderExport(exportId: string): Promise<void> {
  if (!rendererAvailable()) return;
  const [exp] = await db.select().from(exportsTable).where(eq(exportsTable.id, exportId)).limit(1);
  if (!exp) return;
  const set = (patch: Partial<typeof exportsTable.$inferInsert>) => db.update(exportsTable).set(patch).where(eq(exportsTable.id, exportId));
  const fail = async (message: string) => {
    await set({ status: "failed", error: message.slice(0, 400), progress: 0 });
  };
  const [p] = await db.select().from(projects).where(eq(projects.id, exp.projectId)).limit(1);
  const edl = p?.edl as Edl | null;
  const source = p ? localMedia(p.sourceUrl) : null;
  if (!p || !edl || !source) return fail("The source video could not be found on the server.");
  if (!edl.clips.length) return fail("The edit has no clips to render.");

  const work = path.join(RENDER_DIR, `job-${exportId}`);
  if (activeRenders.has(exportId)) return;
  activeRenders.add(exportId);
  await acquireSlot();
  await fs.mkdir(work, { recursive: true });
  try {
    const src = probe(source);
    if (!src.duration || !src.width) return fail("The source video could not be read.");
    const [W, H] = outputSize(edl.aspect);
    // Size of the source after it covers the whole frame.
    const srcAspect = src.width / src.height;
    const [FW, FH] = srcAspect >= W / H ? [even(H * srcAspect), H] : [W, even(W / srcAspect)];
    const look = edl.features.color ? LOOK_FILTERS[edl.color.look] ?? LOOK_FILTERS.Natural : null;
    const filterPath = (file: string) => `${file}:fontsdir=${FONT_DIR}`;
    const fps = 30;

    // Every clip may wrap around the (short) source clip, so split at the wrap point.
    const pieces: { start: number; dur: number; from: number; clipIndex: number }[] = [];
    let cursor = 0;
    edl.clips.forEach((c, clipIndex) => {
      let remaining = c.end - c.start;
      let pos = c.start % src.duration;
      while (remaining > 0.02) {
        const take = Math.min(remaining, src.duration - pos);
        pieces.push({ start: pos, dur: take, from: cursor, clipIndex });
        cursor += take;
        remaining -= take;
        pos = 0;
      }
    });

    const files: string[] = [];
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i];
      const z = edl.features.zooms ? zoomAt(edl, piece.from + 0.06) : 1;
      // Window cut out of the cover-fitted source: smaller when zoomed in, centred on the
      // speaker when tracking is on (otherwise centred in the frame).
      const cw = even(W / z);
      const ch = even(H / z);
      const faces = (p.analysis as { faces?: { t: number; x: number; y: number }[] } | null)?.faces ?? [];
      const focus = edl.features.tracking || edl.features.reel ? faceAt({ faces }, edl.clips[piece.clipIndex].start) : { x: 0.5, y: 0.5 };
      const cx = clamp(focus.x * FW - cw / 2, 0, FW - cw);
      const cy = clamp(focus.y * FH - ch / 2, 0, FH - ch);
      const ass = buildAss(edl, W, H, piece.from, piece.from + piece.dur);
      let assFilter = "";
      if (ass) {
        await fs.writeFile(path.join(work, `captions-${i}.ass`), ass, "utf8");
        assFilter = `,ass=${filterPath(`captions-${i}.ass`)}`;
      }
      const chain = [`scale=${FW}:${FH}`, `crop=${cw}:${ch}:${Math.round(cx)}:${Math.round(cy)}`, `scale=${W}:${H}`, "setsar=1", ...(look ? [look] : []), ...(assFilter ? [assFilter.slice(1)] : [])].join(",");
      const out = `seg-${String(i).padStart(3, "0")}.mp4`;
      await run(["-y", "-ss", piece.start.toFixed(3), "-i", source, "-t", piece.dur.toFixed(3), "-vf", chain, "-r", String(fps), "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", out], work);
      files.push(out);
      await set({ progress: Math.round(((i + 1) / pieces.length) * 88) });
    }

    await fs.writeFile(path.join(work, "list.txt"), files.map((f) => `file '${f}'`).join("\n"), "utf8");
    const outTmp = path.join(work, "out.mp4");
    const args = ["-y", "-f", "concat", "-safe", "0", "-i", "list.txt"];
    let audio: string[] = [];
    const musicFile = edl.features.music && edl.music.id ? path.join(MUSIC_DIR, `${edl.music.id}.mp3`) : null;
    if (musicFile && existsSync(musicFile)) {
      const base = Math.max(0, Math.min(1, edl.music.volume || 0.35));
      const ducked = edl.music.duck && edl.captions.length ? base * 0.22 : base;
      const speech = edl.music.duck ? edl.captions.slice(0, 300).map((c) => `between(t,${c.start.toFixed(2)},${c.end.toFixed(2)})`).join("+") : "";
      const volume = speech ? `if(${speech},${ducked.toFixed(3)},${base.toFixed(3)})` : base.toFixed(3);
      args.push("-stream_loop", "-1", "-i", musicFile);
      audio = ["-map", "1:a", "-af", `volume='${volume}':eval=frame`, "-c:a", "aac", "-b:a", "160k"];
    }
    args.push("-map", "0:v", "-c:v", "copy", ...audio, "-t", edl.duration.toFixed(3), "-movflags", "+faststart", outTmp);
    await run(args, work);
    await set({ progress: 94 });

    await fs.copyFile(outTmp, exportFilePath(exportId));
    const stat = await fs.stat(exportFilePath(exportId));
    await set({
      status: "completed",
      progress: 100,
      sizeBytes: stat.size,
      resolution: `${W} × ${H}`,
      error: null,
      completedAt: new Date(),
    });
  } catch (e) {
    await fail(e instanceof Error ? e.message : "The video could not be rendered.");
  } finally {
    activeRenders.delete(exportId);
    releaseSlot();
    await fs.rm(work, { recursive: true, force: true }).catch(() => undefined);
  }
}

const activeRenders = new Set<string>();
const MAX_CONCURRENT = 2;
let running = 0;
const waiting: (() => void)[] = [];
function acquireSlot(): Promise<void> {
  if (running < MAX_CONCURRENT) {
    running += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => waiting.push(resolve));
}
function releaseSlot() {
  const next = waiting.shift();
  if (next) next();
  else running = Math.max(0, running - 1);
}
const restarts = new Map<string, number>();
let lastResumeCheck = 0;

/**
 * A render that was interrupted (server restart, or a sample export seeded during the
 * build) is simply started again. Only after repeated attempts is it reported as failed.
 */
export async function resumeInterruptedRenders(): Promise<void> {
  if (Date.now() - lastResumeCheck < 30_000) return;
  lastResumeCheck = Date.now();
  const rows = await db.select().from(exportsTable).where(eq(exportsTable.status, "rendering"));
  for (const e of rows) {
    if (activeRenders.has(e.id)) continue;
    if (Date.now() - e.createdAt.getTime() < 60_000) continue;
    const n = restarts.get(e.id) ?? 0;
    if (n >= 2) {
      await db.update(exportsTable).set({ status: "failed", error: "Rendering was interrupted before it finished. Start the export again.", progress: 0 }).where(eq(exportsTable.id, e.id));
      continue;
    }
    restarts.set(e.id, n + 1);
    void renderExport(e.id).catch(() => undefined);
  }
}

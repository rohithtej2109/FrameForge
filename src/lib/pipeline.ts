import type {
  Analysis,
  Aspect,
  BrollItem,
  CaptionStyle,
  Clip,
  Cue,
  Edl,
  EdlSettings,
  Features,
  FaceTrack,
  Pacing,
  Scene,
  Sentence,
  Transition,
  Word,
  Zoom,
} from "./types";
import { FILLERS, RETAKES, scriptFor, type ScriptLine } from "./scripts";
import { BROLL, MUSIC, getLook, getTemplate, type MusicTrack } from "./library";

/* ---------- deterministic randomness ---------- */

export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/* ---------- defaults ---------- */

export const DEFAULT_FEATURES: Features = {
  autoCut: true,
  captions: true,
  highlights: false,
  reel: false,
  broll: false,
  beatSync: false,
  scenes: true,
  color: true,
  audio: true,
  music: true,
  zooms: false,
  bgRemoval: false,
  tracking: false,
};

export const DEFAULT_SETTINGS: EdlSettings = {
  pacing: "steady",
  fillerRemoval: true,
  silenceThresholdMs: 600,
  maxPauseMs: 500,
  zoomAmount: 0.14,
};

export const DEFAULT_CAPTIONS: CaptionStyle = {
  font: "bold",
  size: "md",
  color: "#FFFFFF",
  bg: "pill",
  animation: "pop",
  position: "bottom",
};

export function pacingMaxPause(p: Pacing): number {
  return p === "calm" ? 750 : p === "steady" ? 500 : p === "fast" ? 350 : 250;
}

export function pickMusic(mood: string, rnd = Math.random): MusicTrack {
  const list = MUSIC.filter((m) => m.mood === mood);
  const pool = list.length ? list : MUSIC;
  return pool[Math.floor(rnd() * pool.length)];
}

/* ---------- analysis pipeline (simulated models) ---------- */

const SCENE_LABELS: Record<string, string[]> = {
  vlog: ["Intro hook", "Talking head", "Desk B-roll", "Morning routine", "Key tip", "Outro CTA"],
  tutorial: ["Intro hook", "Screen recording", "Talking head", "Step-by-step demo", "Recap", "Outro CTA"],
  podcast: ["Intro hook", "Host on mic", "Guest answer", "Two-shot", "Key insight", "Outro"],
  lecture: ["Intro hook", "Whiteboard explanation", "Concept diagram", "Exam tip", "Worked example", "Summary", "Quiz"],
  business: ["Intro hook", "Product reveal", "Craft B-roll", "Offer", "Outro CTA"],
  lifestyle: ["Intro hook", "Tip one", "Tip two", "Tip three", "Outro CTA"],
  gaming: ["Intro hook", "Gameplay", "Highlight moment", "Tip", "Outro"],
  news: ["Intro hook", "Headline one", "Headline two", "Sport", "Weather", "Outro"],
  wedding: ["Opening", "Ceremony", "Vows", "Reception", "Closing"],
  cinematic: ["Opening", "Landscape", "Journey", "Summit", "Closing"],
};

export function generateAnalysis(opts: {
  seed: string;
  duration: number;
  template: string;
  language: string;
}): Analysis {
  const rnd = mulberry32(hashSeed(opts.seed + ":" + opts.template + ":" + Math.round(opts.duration)));
  const lines = scriptFor(opts.template, opts.language);
  const fillers = FILLERS[opts.language] ?? FILLERS.en;
  const retake = RETAKES[opts.language] ?? RETAKES.en;
  const template = getTemplate(opts.template);
  const wps = opts.language === "en" ? 3 : 2.1;
  const sentences: Sentence[] = [];
  const faces: FaceTrack[] = [];
  const scenes: Scene[] = [];
  const bpm = pickMusic(template.mood, rnd).bpm;

  let t = 0.5 + rnd() * 0.9;
  let li = 0;
  let n = 0;
  const addWords = (text: string, start: number, rate: number): Word[] => {
    const parts = text.split(/\s+/).filter(Boolean);
    const words: Word[] = [];
    let cursor = start;
    for (const p of parts) {
      const d = Math.max(0.16, (p.length / 5.2) * (0.85 + rnd() * 0.3)) / (rate / 2.6);
      words.push({ text: p, start: round(cursor, 3), end: round(cursor + d, 3) });
      cursor += d + 0.035;
    }
    return words;
  };
  const push = (text: string, kind: Sentence["kind"], score: number, tags: string[], start: number) => {
    const words = addWords(text, start, wps);
    const end = words[words.length - 1]?.end ?? start + 1;
    n++;
    sentences.push({ id: `s${n}`, text, start: round(start, 3), end: round(end, 3), words, kind, score, tags });
    return end;
  };

  const retakeAt = 2 + Math.floor(rnd() * Math.max(1, lines.length - 3));
  while (t < opts.duration - 1.5) {
    const line: ScriptLine = lines[li % lines.length];
    const cycle = Math.floor(li / lines.length);
    if (li === retakeAt && cycle === 0) {
      t = push(retake, "retake", 0.2, ["retake"], t + 0.25);
      t += 0.3 + rnd() * 0.4;
    }
    if (rnd() < 0.28) {
      t = push(fillers[Math.floor(rnd() * fillers.length)], "filler", 0.1, ["filler"], t + 0.05);
      t += 0.05;
    }
    const gapBefore = 0.15 + rnd() * (rnd() < 0.3 ? 1.5 : 0.6);
    const score = Math.min(0.99, Math.max(0.2, line.score + (rnd() - 0.5) * 0.08));
    t = push(line.text, "speech", round(score, 2), line.tags ?? [], t + gapBefore);
    li++;
    if (li >= lines.length * 3 && cycle > 0) break;
  }

  // silences: any gap between consecutive sentences above the threshold
  const silences: { start: number; end: number }[] = [];
  for (let i = 1; i < sentences.length; i++) {
    const gap = sentences[i].start - sentences[i - 1].end;
    if (gap > 0.5) silences.push({ start: sentences[i - 1].end, end: sentences[i].start });
  }

  // scenes: group sentences into labelled scenes
  const labels = SCENE_LABELS[opts.template] ?? SCENE_LABELS.vlog;
  const perScene = 2 + Math.floor(rnd() * 2);
  const startT = 0;
  for (let i = 0; i < sentences.length; i += perScene) {
    const group = sentences.slice(i, i + perScene);
    const labelIdx = Math.min(labels.length - 1, Math.floor(i / perScene));
    const label = labels[labelIdx];
    const kind: Scene["kind"] = /B-roll|Landscape|Product|Craft|Gameplay|Ceremony|Reception/.test(label)
      ? "broll"
      : /Intro|Opening/.test(label)
        ? "intro"
        : /Outro|Closing|Summary/.test(label)
          ? "outro"
          : /Screen|Whiteboard|diagram|demo/.test(label)
            ? "screen"
            : "talking";
    scenes.push({
      start: round(group[0].start - 0.3, 2),
      end: round(group[group.length - 1].end + 0.3, 2),
      label,
      kind,
      tags: [...new Set(group.flatMap((s) => s.tags))],
    });
  }
  if (scenes.length) {
    scenes[0].start = startT;
    scenes[scenes.length - 1].end = round(opts.duration, 2);
  }

  // face track (speaker position, normalised) – wobbles and occasionally moves
  for (let ft = 0; ft < opts.duration; ft += 0.4) {
    const drift = Math.sin(ft / 4.2 + rnd() * 0.2) * 0.16;
    const side = opts.template === "podcast" ? (Math.floor(ft / 6) % 2 === 0 ? -0.14 : 0.14) : 0;
    faces.push({ t: round(ft, 2), x: round(0.5 + drift + side + (rnd() - 0.5) * 0.02, 3), y: round(0.46 + Math.cos(ft / 6) * 0.04, 3) });
  }

  const beats: number[] = [];
  for (let b = 0; b < opts.duration; b += 60 / bpm) beats.push(round(b, 3));

  const ranked = [...sentences].filter((s) => s.kind === "speech").sort((a, b) => b.score - a.score).slice(0, 3);
  const highlights = ranked.map((s) => ({
    start: s.start,
    end: s.end,
    score: s.score,
    reason: s.tags?.includes("intro")
      ? "Strong hook"
      : s.tags?.includes("outro")
        ? "Clear call to action"
        : s.tags?.includes("tip") || s.tags?.includes("exam tip")
          ? "Key takeaway"
          : "High-energy moment",
  }));

  return {
    language: opts.language,
    languageName: opts.language === "ta" ? "Tamil" : opts.language === "hi" ? "Hindi" : "English",
    sentences,
    silences,
    scenes,
    beats,
    bpm,
    faces,
    highlights,
    speakers: opts.template === "podcast" ? 2 : 1,
    mood: template.mood,
    wordCount: sentences.reduce((a, s) => a + s.words.length, 0),
    duration: round(opts.duration, 2),
  };
}

/* ---------- EDL construction ---------- */

export interface EdlInput {
  analysis: Analysis;
  sentences: Sentence[];
  features: Features;
  settings: EdlSettings;
  aspect: Aspect;
  captionStyle: CaptionStyle;
  look: string;
  music: Edl["music"] | null;
  audio: Edl["audio"];
  background: Edl["background"];
  notes?: string[];
  version?: number;
}

export function buildEdl(input: EdlInput): Edl {
  const { analysis, sentences, features, settings, aspect } = input;
  const rnd = mulberry32(hashSeed("edl:" + sentences.length + ":" + settings.pacing + ":" + aspect));
  const maxPause = settings.pacing === "steady" ? settings.maxPauseMs : pacingMaxPause(settings.pacing);

  let kept = sentences.filter((s) => !s.deleted);
  const fillersRemoved = kept.filter((s) => s.kind === "filler").length;
  const retakesRemoved = kept.filter((s) => s.kind === "retake").length;
  if (settings.fillerRemoval) kept = kept.filter((s) => s.kind !== "filler");
  if (features.autoCut) kept = kept.filter((s) => s.kind !== "retake");

  let highlightCut = false;
  if (features.highlights) {
    const scored = kept.filter((s) => s.kind === "speech").sort((a, b) => b.score - a.score);
    const chosen = new Set<string>();
    let total = 0;
    for (const s of scored) {
      if (total >= 54) break;
      chosen.add(s.id);
      total += s.end - s.start;
    }
    kept = kept.filter((s) => chosen.has(s.id));
    highlightCut = true;
  }

  // ranges with small handles
  const lead = 0.06;
  const tail = 0.14;
  const ranges = kept.map((s) => ({ s, start: Math.max(0, s.start - lead), end: Math.min(analysis.duration, s.end + tail) }));

  const clips: Clip[] = [];
  let removedSilence = 0;
  const gaps: number[] = [];
  for (let i = 0; i < ranges.length; i++) {
    const r = ranges[i];
    const prev = clips[clips.length - 1];
    const gap = prev ? r.start - prev.end : 0;
    const keepGap = !features.autoCut || gap <= maxPause / 1000;
    if (prev && keepGap && gap > 0) {
      prev.end = r.start;
      prev.sentenceIds.push(r.s.id);
    } else {
      if (prev && gap > 0) {
        removedSilence += gap;
        gaps.push(gap);
      }
      const reasons: string[] = [];
      if (prev) reasons.push(gap > 0 ? "silence removed" : "jump cut");
      clips.push({
        id: `c${clips.length + 1}`,
        start: round(r.start, 3),
        end: round(r.end, 3),
        label: r.s.text.split(/\s+/).slice(0, 6).join(" ") + (r.s.text.split(/\s+/).length > 6 ? "…" : ""),
        reasons,
        sentenceIds: [r.s.id],
      });
    }
  }
  if (clips.length === 0 && sentences.length) {
    const s = sentences[0];
    clips.push({ id: "c1", start: s.start, end: s.end, label: s.text, reasons: [], sentenceIds: [s.id] });
  }

  const offsets: number[] = [];
  let cursor = 0;
  for (const c of clips) {
    offsets.push(cursor);
    cursor += c.end - c.start;
  }
  const duration = round(cursor, 2);
  const toTl = (src: number) => {
    for (let i = 0; i < clips.length; i++) {
      if (src >= clips[i].start - 1e-6 && src <= clips[i].end + 1e-6) return round(offsets[i] + (src - clips[i].start), 3);
    }
    return null;
  };

  // captions
  const captions: Cue[] = [];
  if (features.captions) {
    let k = 0;
    for (const s of kept) {
      const chunks: Word[][] = [];
      let cur: Word[] = [];
      for (const w of s.words) {
        cur.push(w);
        const punct = /[,.!?;:]$/.test(w.text);
        if (cur.length >= 7 || punct) {
          chunks.push(cur);
          cur = [];
        }
      }
      if (cur.length) chunks.push(cur);
      for (const ch of chunks) {
        const start = toTl(ch[0].start);
        const end = toTl(ch[ch.length - 1].end);
        if (start === null || end === null) continue;
        k++;
        captions.push({
          id: `cue${k}`,
          start: start,
          end: end,
          text: ch.map((w) => w.text).join(" "),
          words: ch.map((w) => ({ text: w.text, start: toTl(w.start) ?? start, end: toTl(w.end) ?? end })),
          srcStart: ch[0].start,
          srcEnd: ch[ch.length - 1].end,
        });
      }
    }
  }

  // zooms
  const zooms: Zoom[] = [];
  if (features.zooms) {
    const every = settings.pacing === "calm" ? 4 : settings.pacing === "steady" ? 3 : 2;
    let z = 0;
    for (let i = 1; i < clips.length; i += every) {
      z++;
      zooms.push({ id: `z${z}`, clipIndex: i, at: round(offsets[i] + 0.05, 2), scale: round(1 + settings.zoomAmount * (z % 2 === 0 ? 0.65 : 1), 3), duration: 0.35 });
    }
  }

  // transitions
  const transitions: Transition[] = [];
  const snap = (at: number) => {
    if (!features.beatSync || !analysis.beats.length) return round(at, 2);
    const step = 60 / analysis.bpm;
    return round(Math.round(at / step) * step, 2);
  };
  for (let i = 1; i < clips.length; i++) {
    const at = offsets[i];
    const sceneChange = analysis.scenes.some((sc) => clips[i].start >= sc.start && clips[i].start <= sc.start + 0.6);
    let type: Transition["type"] = "cut";
    if (settings.pacing === "calm") type = sceneChange ? "dissolve" : i % 3 === 0 ? "dissolve" : "cut";
    else if (settings.pacing === "steady") type = sceneChange ? "dissolve" : "cut";
    else if (settings.pacing === "fast") type = i % 4 === 0 ? "zoom" : "cut";
    else type = i % 5 === 0 ? "glitch" : "cut";
    transitions.push({ id: `t${i}`, clipIndex: i, at: snap(at), type });
  }

  // b-roll inserts over talking sections
  const broll: BrollItem[] = [];
  if (features.broll) {
    const candidates = analysis.scenes.filter((sc) => sc.kind !== "intro" && sc.kind !== "outro");
    let b = 0;
    for (const sc of candidates) {
      if (b >= 3) break;
      const at = toTl(sc.start + 0.4);
      if (at === null) continue;
      const match = BROLL.find((a) => a.tags.some((t) => sc.tags.includes(t))) ?? BROLL[Math.floor(rnd() * BROLL.length)];
      b++;
      broll.push({ id: `b${b}`, srcAt: round(sc.start + 0.4, 3), at, duration: Math.min(3, round(sc.end - sc.start - 0.4, 2)), assetId: match.id, title: match.title, url: match.url });
    }
  }

  const look = getLook(input.look);
  const notes = [...(input.notes ?? [])];
  if (highlightCut) notes.unshift("Highlight cut: kept the highest-scoring moments, capped at 60 s");
  if (features.beatSync) notes.push(`Transitions snapped to the ${analysis.bpm} BPM beat grid`);
  if (features.reel) notes.push("Reel mode: 9:16 crop follows the speaker");
  if (features.bgRemoval) notes.push(`Background replaced with ${input.background.replacement}`);
  if (!features.autoCut) notes.push("Silence removal off: pauses kept");

  return {
    version: input.version ?? 1,
    aspect,
    sourceDuration: analysis.duration,
    duration,
    clips,
    captions,
    captionStyle: input.captionStyle,
    zooms,
    transitions,
    broll,
    music: input.music
      ? { ...input.music }
      : { id: null, title: "No music", mood: "none", bpm: analysis.bpm, volume: 0, duck: true },
    color: { look: look.name, exposure: look.exposure, contrast: look.contrast, saturation: look.saturation, temperature: look.temperature },
    audio: { ...input.audio },
    background: { ...input.background },
    features: { ...features },
    settings: { ...settings },
    notes,
    stats: {
      removedSilence: round(removedSilence, 1),
      removedFillers: fillersRemoved + retakesRemoved,
      sentences: sentences.filter((s) => !s.deleted).length,
      words: kept.reduce((a, s) => a + s.words.length, 0),
    },
  };
}

/* ---------- EDL helpers ---------- */

export function clipOffsets(edl: Edl): number[] {
  const out: number[] = [];
  let c = 0;
  for (const clip of edl.clips) {
    out.push(c);
    c += clip.end - clip.start;
  }
  return out;
}

export function tlToSource(edl: Edl, t: number): { source: number; clipIndex: number } {
  const offsets = clipOffsets(edl);
  for (let i = 0; i < edl.clips.length; i++) {
    const len = edl.clips[i].end - edl.clips[i].start;
    if (t < offsets[i] + len || i === edl.clips.length - 1) {
      return { source: edl.clips[i].start + Math.max(0, Math.min(len, t - offsets[i])), clipIndex: i };
    }
  }
  return { source: 0, clipIndex: 0 };
}

export function sourceToTl(edl: Edl, src: number): number | null {
  const offsets = clipOffsets(edl);
  for (let i = 0; i < edl.clips.length; i++) {
    const c = edl.clips[i];
    if (src >= c.start && src <= c.end) return round(offsets[i] + (src - c.start), 3);
  }
  return null;
}

export function faceAt(analysis: { faces: FaceTrack[] } | null | undefined, t: number): FaceTrack {
  if (!analysis || !analysis.faces.length) return { t, x: 0.5, y: 0.46 };
  let best = analysis.faces[0];
  for (const f of analysis.faces) {
    if (Math.abs(f.t - t) < Math.abs(best.t - t)) best = f;
  }
  return best;
}

export function zoomAt(edl: Edl, t: number): number {
  const offsets = clipOffsets(edl);
  for (let i = 0; i < edl.clips.length; i++) {
    const len = edl.clips[i].end - edl.clips[i].start;
    if (t < offsets[i] + len || i === edl.clips.length - 1) {
      // The zoom is attached to this clip only, so the picture cuts back to the
      // normal framing with the next clip instead of staying zoomed in.
      const z = edl.zooms.find((x) => x.clipIndex === i);
      return z && t >= z.at ? z.scale : 1;
    }
  }
  return 1;
}

/* ---------- prompt-based editing ---------- */

export interface PromptPatch {
  settings: Partial<EdlSettings>;
  features: Partial<Features>;
  captionStyle: Partial<CaptionStyle>;
  look?: string;
  mood?: string;
  musicOff?: boolean;
  aspect?: Aspect;
  background?: Partial<Edl["background"]>;
  notes: string[];
}

export function parsePrompt(prompt: string): PromptPatch {
  const p = prompt.toLowerCase();
  const patch: PromptPatch = { settings: {}, features: {}, captionStyle: {}, notes: [] };
  const has = (...re: RegExp[]) => re.some((r) => r.test(p));

  if (has(/fast[- ]paced|snappy|quick|punchy|energetic|upbeat pace|rapid/)) {
    patch.settings.pacing = has(/snappy|rapid|very fast/) ? "snappy" : "fast";
    patch.notes.push(`Pacing → ${patch.settings.pacing}`);
  } else if (has(/slow|calm|relax|chill|cinematic pace|gentle/)) {
    patch.settings.pacing = "calm";
    patch.notes.push("Pacing → calm");
  } else if (has(/steady|balanced|natural pacing/)) {
    patch.settings.pacing = "steady";
    patch.notes.push("Pacing → steady");
  }

  if (has(/no captions|without captions|remove captions/)) {
    patch.features.captions = false;
    patch.notes.push("Captions → off");
  } else {
    if (has(/bold|big caption|large caption|thick/)) {
      patch.captionStyle.font = "bold";
      patch.captionStyle.size = "lg";
      patch.captionStyle.bg = "pill";
      patch.captionStyle.animation = "pop";
      patch.notes.push("Captions → bold, large");
    } else if (has(/minimal|clean caption|simple caption/)) {
      patch.captionStyle.font = "clean";
      patch.captionStyle.size = "md";
      patch.captionStyle.bg = "box";
      patch.captionStyle.animation = "fade";
      patch.notes.push("Captions → minimal");
    } else if (has(/serif|elegant|classic/)) {
      patch.captionStyle.font = "serif";
      patch.captionStyle.bg = "none";
      patch.captionStyle.animation = "fade";
      patch.notes.push("Captions → elegant serif");
    } else if (has(/caption|subtitle/)) {
      patch.features.captions = true;
      patch.captionStyle.animation = "pop";
      patch.notes.push("Captions → on, animated");
    }
    if (has(/karaoke/)) {
      patch.captionStyle.bg = "karaoke";
      patch.captionStyle.animation = "karaoke";
      patch.notes.push("Captions → karaoke word highlight");
    }
    if (has(/yellow/)) patch.captionStyle.color = "#FFE14D";
    else if (has(/white caption|white text/)) patch.captionStyle.color = "#FFFFFF";
    else if (has(/black text|black caption/)) patch.captionStyle.color = "#111318";
  }

  if (has(/no music|silent|without music|remove music/)) {
    patch.musicOff = true;
    patch.notes.push("Music → off");
  } else {
    const moods: [RegExp, string][] = [
      [/lo-?fi|chill hop|study/, "lo-fi"],
      [/cinematic|epic|orchestral|trailer|film score/, "cinematic"],
      [/corporate|clean|professional|business/, "corporate"],
      [/upbeat|energetic|happy|dance|driving/, "upbeat"],
      [/acoustic|warm|folky|wedding/, "acoustic"],
      [/electronic|edm|synth|pixel|retro/, "electronic"],
      [/quirky|funny|playful/, "quirky"],
      [/chill|relaxed|ambient/, "chill"],
    ];
    for (const [re, mood] of moods) {
      if (re.test(p)) {
        patch.mood = mood;
        patch.notes.push(`Music → ${mood}`);
        break;
      }
    }
  }

  const looks: [RegExp, string][] = [
    [/teal|orange|film look|cinematic look|movie/, "Teal & Orange"],
    [/golden|warm|sunset/, "Golden Hour"],
    [/cool|cold|blue/, "Cool Blue"],
    [/vibrant|punchy colou?r|saturated/, "Vibrant"],
    [/pastel|soft colou?r|dreamy/, "Soft Pastel"],
    [/black and white|monochrome|noir|bw\b/, "Noir"],
    [/natural colou?r|no filter|true colou?r/, "Natural"],
  ];
  for (const [re, look] of looks) {
    if (re.test(p)) {
      patch.look = look;
      patch.notes.push(`Colour → ${look}`);
      break;
    }
  }

  if (has(/zoom|punch[- ]in|jump cut/)) {
    patch.features.zooms = true;
    patch.notes.push("Added punch-in zooms");
  }
  if (has(/beat|sync to music|music sync|rhythm/)) {
    patch.features.beatSync = true;
    patch.notes.push("Cuts synced to the beat");
  }
  if (has(/b-?roll|stock footage|stock clips/)) {
    patch.features.broll = true;
    patch.notes.push("B-roll suggestions added");
  }
  if (has(/highlight|best moments|short version|under \d+ ?s|trailer/)) {
    patch.features.highlights = true;
    patch.notes.push("Highlight cut enabled");
  }
  if (has(/reel|shorts?\b|9:?16|vertical|tiktok/)) {
    patch.aspect = "9:16";
    patch.features.reel = true;
    patch.features.tracking = true;
    patch.notes.push("Format → 9:16 with speaker tracking");
  } else if (has(/square|1:1/)) {
    patch.aspect = "1:1";
    patch.notes.push("Format → 1:1 square");
  } else if (has(/landscape|16:9|youtube/)) {
    patch.aspect = "16:9";
    patch.notes.push("Format → 16:9 landscape");
  }
  if (has(/keep (the )?(pauses|silence)|natural pauses/)) {
    patch.features.autoCut = false;
    patch.notes.push("Pauses kept");
  }
  if (has(/remove (the )?silence|cut silence|tight/)) {
    patch.features.autoCut = true;
    patch.notes.push("Silence removed");
  }
  if (has(/blur(red)? background|remove (the )?background|no green screen|background blur/)) {
    patch.features.bgRemoval = true;
    patch.background = { remove: true, replacement: "blur" };
    patch.notes.push("Background → blurred (no green screen)");
  } else if (has(/studio background|office background|replace background/)) {
    patch.features.bgRemoval = true;
    patch.background = { remove: true, replacement: "studio" };
    patch.notes.push("Background → studio");
  }
  if (has(/clean (the )?audio|remove noise|noise removal|voice enhance/)) {
    patch.features.audio = true;
    patch.notes.push("Audio cleanup on");
  }
  if (has(/keep filler|keep um/)) {
    patch.settings.fillerRemoval = false;
    patch.notes.push("Filler words kept");
  }
  if (patch.notes.length === 0) patch.notes.push("No specific changes detected, keeping the current style");
  return patch;
}

export function applyPatch(input: {
  edl: Edl;
  analysis: Analysis;
  sentences: Sentence[];
  patch: PromptPatch;
}): Edl {
  const { edl, patch } = input;
  const settings: EdlSettings = { ...edl.settings, ...patch.settings };
  if (patch.settings.pacing && !patch.settings.maxPauseMs) settings.maxPauseMs = pacingMaxPause(settings.pacing);
  const features: Features = { ...edl.features, ...patch.features };
  const captionStyle: CaptionStyle = { ...edl.captionStyle, ...patch.captionStyle };
  const music = patch.musicOff
    ? null
    : patch.mood
      ? (() => {
          const m = pickMusic(patch.mood);
          return { id: m.id, title: m.title, mood: m.mood, bpm: m.bpm, volume: edl.music.volume || 0.35, duck: true };
        })()
      : edl.music.id
        ? edl.music
        : null;
  return buildEdl({
    analysis: input.analysis,
    sentences: input.sentences,
    features,
    settings,
    aspect: patch.aspect ?? edl.aspect,
    captionStyle,
    look: patch.look ?? edl.color.look,
    music,
    audio: edl.audio,
    background: { ...edl.background, ...patch.background },
    notes: [...edl.notes.filter((n) => !/^Prompt:/.test(n)), ...patch.notes.map((n) => "Prompt: " + n)],
    version: edl.version + 1,
  });
}

/* ---------- template application ---------- */

export function templateEdl(input: {
  analysis: Analysis;
  sentences: Sentence[];
  templateId: string;
  aspect?: Aspect;
  version?: number;
  prompt?: string;
}): Edl {
  const tpl = getTemplate(input.templateId);
  const features: Features = { ...DEFAULT_FEATURES, ...tpl.features };
  const settings: EdlSettings = { ...DEFAULT_SETTINGS, pacing: tpl.pacing, ...tpl.settings };
  if (!tpl.settings.maxPauseMs) settings.maxPauseMs = pacingMaxPause(tpl.pacing);
  const m = pickMusic(tpl.mood);
  let edl = buildEdl({
    analysis: input.analysis,
    sentences: input.sentences,
    features,
    settings,
    aspect: input.aspect ?? tpl.aspect,
    captionStyle: { ...tpl.captionStyle },
    look: tpl.look,
    music: { id: m.id, title: m.title, mood: m.mood, bpm: m.bpm, volume: 0.35, duck: true },
    audio: { noiseRemoval: true, voiceEnhance: true, autoLevel: true },
    background: { remove: false, replacement: "none" },
    notes: [`Template: ${tpl.name}`],
    version: input.version ?? 1,
  });
  if (input.prompt && input.prompt.trim()) {
    const patch = parsePrompt(input.prompt);
    edl = applyPatch({ edl, analysis: input.analysis, sentences: input.sentences, patch });
    edl.version = input.version ?? 1;
  }
  return edl;
}

export function formatTime(sec: number, withFrames = false): string {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const base = `${m}:${s.toString().padStart(2, "0")}`;
  if (!withFrames) return base;
  const f = Math.floor((sec % 1) * 30);
  return `${base}.${f.toString().padStart(2, "0")}`;
}

export function formatDuration(sec: number): string {
  if (!sec) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function formatBytes(b: number): string {
  if (!b) return "0 MB";
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

/* ---------- manual edit helpers (trims, splits, deletions) ---------- */

function remap(edl: Edl, clips: Clip[]): Edl {
  const base: Edl = { ...edl, clips };
  const offsets = clipOffsets(base);
  const duration = round(clips.reduce((a, c) => a + c.end - c.start, 0), 2);
  const captions: Cue[] = [];
  for (const c of edl.captions) {
    const s = sourceToTl(base, c.srcStart);
    if (s === null) continue;
    const e = sourceToTl(base, c.srcEnd);
    const end = e === null ? s : Math.max(s, e);
    if (end - s < 0.05) continue;
    const words = c.words
      .map((w) => {
        // word times were relative to the previous timeline; re-derive from source span
        const span = Math.max(0.01, c.srcEnd - c.srcStart);
        const ws = sourceToTl(base, c.srcStart + ((w.start - c.start) / Math.max(0.01, c.end - c.start)) * span);
        const we = sourceToTl(base, c.srcStart + ((w.end - c.start) / Math.max(0.01, c.end - c.start)) * span);
        return { text: w.text, start: ws ?? s, end: we ?? end };
      })
      .filter((w) => w.end > s && w.start < end)
      .map((w) => ({ ...w, start: Math.max(s, w.start), end: Math.min(end, w.end) }));
    captions.push({ ...c, start: s, end, words: words.length ? words : c.words });
  }
  const zooms = edl.zooms.filter((z) => z.clipIndex < clips.length).map((z) => ({ ...z, at: round(offsets[z.clipIndex] + 0.05, 2) }));
  const step = edl.music.id ? 60 / edl.music.bpm : 0;
  const transitions = edl.transitions.filter((t) => t.clipIndex < clips.length && t.clipIndex > 0).map((t) => ({ ...t, at: edl.features.beatSync && step ? round(Math.round(offsets[t.clipIndex] / step) * step, 2) : round(offsets[t.clipIndex], 2) }));
  const broll = edl.broll
    .map((b) => ({ ...b, at: sourceToTl(base, b.srcAt) }))
    .filter((b): b is BrollItem => b.at !== null)
    .map((b) => ({ ...b, at: b.at as number }));
  return { ...base, duration, captions, zooms, transitions, broll };
}

export function trimClip(edl: Edl, id: string, start: number, end: number): Edl | null {
  const i = edl.clips.findIndex((c) => c.id === id);
  if (i < 0) return null;
  const prev = edl.clips[i - 1];
  const next = edl.clips[i + 1];
  const minStart = prev ? prev.end : 0;
  const maxEnd = next ? next.start : edl.sourceDuration;
  const s = Math.max(minStart, Math.min(start, end - 0.2));
  const e = Math.min(maxEnd, Math.max(end, s + 0.2));
  const clips = edl.clips.map((c, k) => (k === i ? { ...c, start: round(s, 3), end: round(e, 3), reasons: ["trimmed"] } : c));
  return { ...remap(edl, clips), version: edl.version + 1 };
}

export function splitClipAt(edl: Edl, t: number): Edl | null {
  const offsets = clipOffsets(edl);
  for (let i = 0; i < edl.clips.length; i++) {
    const c = edl.clips[i];
    const len = c.end - c.start;
    const local = t - offsets[i];
    if (local >= 0.2 && local <= len - 0.2) {
      const cut = round(c.start + local, 3);
      const a: Clip = { ...c, id: `${c.id}a`, end: cut, reasons: [...c.reasons, "split"] };
      const b: Clip = { ...c, id: `${c.id}b`, start: cut, sentenceIds: c.sentenceIds, reasons: ["split"] };
      const clips = [...edl.clips.slice(0, i), a, b, ...edl.clips.slice(i + 1)];
      return { ...remap(edl, clips), version: edl.version + 1 };
    }
  }
  return null;
}

export function deleteClip(edl: Edl, id: string): Edl | null {
  const clips = edl.clips.filter((c) => c.id !== id);
  if (!clips.length) return null;
  return { ...remap(edl, clips), version: edl.version + 1 };
}

export function addBrollAt(edl: Edl, t: number, asset: BrollItem, duration = 2.5): Edl {
  const id = `b${edl.broll.length + 1}_${Date.now().toString(36)}`;
  const src = tlToSource(edl, t).source;
  const broll = [...edl.broll, { id, at: round(t, 2), duration, assetId: asset.assetId, title: asset.title, url: asset.url, srcAt: round(src, 3) }];
  return { ...edl, broll, version: edl.version + 1 };
}

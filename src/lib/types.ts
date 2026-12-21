export type Aspect = "16:9" | "9:16" | "1:1" | "4:5";
export type Pacing = "calm" | "steady" | "fast" | "snappy";

export interface Word {
  text: string;
  start: number;
  end: number;
}

export interface Sentence {
  id: string;
  text: string;
  start: number;
  end: number;
  words: Word[];
  kind: "speech" | "filler" | "retake";
  deleted?: boolean;
  score: number;
  tags: string[];
}

export interface Scene {
  start: number;
  end: number;
  label: string;
  kind: "talking" | "screen" | "broll" | "intro" | "outro";
  tags: string[];
}

export interface Highlight {
  start: number;
  end: number;
  score: number;
  reason: string;
}

export interface FaceTrack {
  t: number;
  x: number;
  y: number;
}

export interface Analysis {
  language: string;
  languageName: string;
  sentences: Sentence[];
  silences: { start: number; end: number }[];
  scenes: Scene[];
  beats: number[];
  bpm: number;
  faces: FaceTrack[];
  highlights: Highlight[];
  speakers: number;
  mood: string;
  wordCount: number;
  duration: number;
}

export interface CaptionStyle {
  font: "bold" | "clean" | "serif" | "mono";
  size: "sm" | "md" | "lg";
  color: string;
  bg: "none" | "pill" | "box" | "karaoke";
  animation: "pop" | "slide" | "fade" | "karaoke" | "none";
  position: "bottom" | "center" | "top";
}

export interface Clip {
  id: string;
  start: number;
  end: number;
  label: string;
  reasons: string[];
  sentenceIds: string[];
}

export interface Cue {
  id: string;
  start: number;
  end: number;
  text: string;
  words: { text: string; start: number; end: number }[];
  srcStart: number;
  srcEnd: number;
}

export interface Zoom {
  id: string;
  at: number;
  scale: number;
  duration: number;
  clipIndex: number;
}

export interface Transition {
  id: string;
  at: number;
  type: "cut" | "dissolve" | "zoom" | "glitch" | "wipe";
  clipIndex: number;
}

export interface BrollItem {
  id: string;
  at: number;
  duration: number;
  assetId: string;
  title: string;
  url: string;
  srcAt: number;
}

export interface Features {
  autoCut: boolean;
  captions: boolean;
  highlights: boolean;
  reel: boolean;
  broll: boolean;
  beatSync: boolean;
  scenes: boolean;
  color: boolean;
  audio: boolean;
  music: boolean;
  zooms: boolean;
  bgRemoval: boolean;
  tracking: boolean;
}

export interface EdlSettings {
  pacing: Pacing;
  fillerRemoval: boolean;
  silenceThresholdMs: number;
  maxPauseMs: number;
  zoomAmount: number;
}

export interface Edl {
  version: number;
  aspect: Aspect;
  sourceDuration: number;
  duration: number;
  clips: Clip[];
  captions: Cue[];
  captionStyle: CaptionStyle;
  zooms: Zoom[];
  transitions: Transition[];
  broll: BrollItem[];
  music: { id: string | null; title: string; mood: string; bpm: number; volume: number; duck: boolean };
  color: { look: string; exposure: number; contrast: number; saturation: number; temperature: number };
  audio: { noiseRemoval: boolean; voiceEnhance: boolean; autoLevel: boolean };
  background: { remove: boolean; replacement: string };
  features: Features;
  settings: EdlSettings;
  notes: string[];
  stats: { removedSilence: number; removedFillers: number; sentences: number; words: number };
}

export interface JobStep {
  key: string;
  label: string;
  ms: number;
}

export interface JobView {
  id: string;
  type: string;
  status: string;
  progress: number;
  stage: string;
  steps: { key: string; label: string; state: "done" | "running" | "pending" }[];
  projectId: string | null;
  result: Record<string, unknown> | null;
  error: string | null;
  createdAt: string;
  startedAt: string;
  completedAt: string | null;
}

export interface DubTrack {
  language: string;
  languageName: string;
  voice: string;
  status: "processing" | "ready";
}

export interface UserPrefs {
  defaultAspect?: Aspect;
  defaultTemplate?: string;
  captionSize?: "sm" | "md" | "lg";
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
  plan: string;
  preferences: UserPrefs;
}

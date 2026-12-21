import type { Aspect, CaptionStyle, EdlSettings, Pacing, Edl } from "./types";

export interface MusicTrack {
  id: string;
  url: string;
  title: string;
  artist: string;
  mood: string;
  bpm: number;
  duration: number;
  color: string;
  tags: string[];
}

export const MOODS = ["upbeat", "lo-fi", "cinematic", "corporate", "chill", "quirky", "acoustic", "electronic"];

export const MUSIC: MusicTrack[] = [
  { id: "m_sunrise", url: "/music/m_sunrise.mp3", title: "Sunrise Drive", artist: "Montage Studio Sessions", mood: "upbeat", bpm: 118, duration: 16, color: "#ffb347", tags: ["vlog", "morning", "travel"] },
  { id: "m_paper", url: "/music/m_paper.mp3", title: "Paper Planes", artist: "Luma Fields", mood: "upbeat", bpm: 124, duration: 31, color: "#ffd166", tags: ["business", "product", "promo"] },
  { id: "m_tapedeck", url: "/music/m_tapedeck.mp3", title: "Tapedeck Sunday", artist: "Montage Studio Sessions", mood: "lo-fi", bpm: 82, duration: 23, color: "#b79cff", tags: ["study", "tutorial", "chill"] },
  { id: "m_rain", url: "/music/m_rain.mp3", title: "Rain on Glass", artist: "Oto Haze", mood: "lo-fi", bpm: 76, duration: 25, color: "#9aa7ff", tags: ["vlog", "reflective"] },
  { id: "m_ridge", url: "/music/m_ridge.mp3", title: "Above the Ridge", artist: "North Signal", mood: "cinematic", bpm: 96, duration: 20, color: "#7fd1ff", tags: ["travel", "wedding", "film"] },
  { id: "m_horizon", url: "/music/m_horizon.mp3", title: "New Horizon", artist: "North Signal", mood: "cinematic", bpm: 104, duration: 18, color: "#6fc3ff", tags: ["epic", "trailer", "news"] },
  { id: "m_boardroom", url: "/music/m_boardroom.mp3", title: "Clean Slate", artist: "Kestrel", mood: "corporate", bpm: 112, duration: 17, color: "#8ad9b8", tags: ["business", "pitch", "explain"] },
  { id: "m_focus", url: "/music/m_focus.mp3", title: "Focus Mode", artist: "Kestrel", mood: "corporate", bpm: 100, duration: 19, color: "#74d0c0", tags: ["tutorial", "lecture"] },
  { id: "m_porch", url: "/music/m_porch.mp3", title: "Porch Light", artist: "Ivy & Pine", mood: "acoustic", bpm: 90, duration: 21, color: "#f4a261", tags: ["wedding", "family", "warm"] },
  { id: "m_pixel", url: "/music/m_pixel.mp3", title: "Pixel Rush", artist: "8-Bit Arcade", mood: "electronic", bpm: 140, duration: 27, color: "#ff7ab6", tags: ["gaming", "fast"] },
  { id: "m_wobble", url: "/music/m_wobble.mp3", title: "Wobble King", artist: "The Quirk", mood: "quirky", bpm: 108, duration: 18, color: "#ffe066", tags: ["funny", "shorts"] },
  { id: "m_lantern", url: "/music/m_lantern.mp3", title: "Lantern Festival", artist: "Ivy & Pine", mood: "acoustic", bpm: 92, duration: 21, color: "#ff9f6b", tags: ["food", "cooking", "culture"] },
];

export interface BrollAsset {
  id: string;
  title: string;
  type: "image" | "video";
  url: string;
  tags: string[];
  color: string;
}

export const BROLL: BrollAsset[] = [
  { id: "b_ringlight", title: "Creator filming with ring light", type: "image", url: "/img/b-ringlight.jpg", tags: ["camera", "creator", "desk", "studio"], color: "#3a2f2a" },
  { id: "b_phone", title: "Reviewing clips on a phone", type: "image", url: "/img/b-phone.jpg", tags: ["phone", "review", "social"], color: "#2a2f3a" },
  { id: "b_call", title: "Business video call at home", type: "image", url: "/img/b-call.jpg", tags: ["call", "meeting", "business"], color: "#2f2a3a" },
  { id: "b_studio", title: "Podcast studio microphones", type: "image", url: "/img/b-studio.jpg", tags: ["podcast", "microphone", "studio"], color: "#3a3232" },
  { id: "b_ingredients", title: "Fresh coffee beans and ingredients", type: "image", url: "/img/b-ingredients.jpg", tags: ["coffee", "product", "food", "craft"], color: "#3b2d22" },
  { id: "b_notes", title: "Taking notes in a cafe", type: "image", url: "/img/b-notes.jpg", tags: ["notes", "study", "cafe", "plan"], color: "#33291f" },
  { id: "b_barista", title: "Barista at work behind the counter", type: "image", url: "/img/b-barista.jpg", tags: ["coffee", "cafe", "business"], color: "#3a2a20" },
  { id: "b_vlogger", title: "Recording a selfie vlog outdoors", type: "image", url: "/img/b-vlogger.jpg", tags: ["vlog", "creator", "outdoor"], color: "#2a3340" },
  { id: "v_desk", title: "Talking head at desk", type: "video", url: "/api/media/file/seed/vlog-desk.mp4", tags: ["desk", "talking", "creator"], color: "#2b2b33" },
  { id: "v_vertical", title: "Vertical creator shot", type: "video", url: "/api/media/file/seed/shorts-vertical.mp4", tags: ["reel", "shorts", "creator"], color: "#2b2b33" },
  { id: "v_cafe", title: "Cafe owner presenting product", type: "video", url: "/api/media/file/seed/cafe.mp4", tags: ["business", "product", "cafe"], color: "#3a2b20" },
  { id: "v_lifestyle", title: "Lifestyle creator to camera", type: "video", url: "/api/media/file/seed/lifestyle.mp4", tags: ["vlog", "lifestyle", "creator"], color: "#2b3138" },
];

export interface StyleTemplate {
  id: string;
  name: string;
  description: string;
  accent: string;
  pacing: Pacing;
  captionStyle: CaptionStyle;
  look: string;
  mood: string;
  aspect: Aspect;
  features: Partial<Edl["features"]>;
  settings: Partial<EdlSettings>;
}

export const STYLE_TEMPLATES: StyleTemplate[] = [
  { id: "vlog", name: "Vlog", description: "Warm, personal and punchy. Jump cuts, pop captions and an upbeat bed.", accent: "#ffb347", pacing: "fast", captionStyle: { font: "bold", size: "lg", color: "#FFFFFF", bg: "pill", animation: "pop", position: "bottom" }, look: "Golden Hour", mood: "upbeat", aspect: "16:9", features: { autoCut: true, captions: true, zooms: true, music: true, color: true, broll: true }, settings: {} },
  { id: "tutorial", name: "Tutorial", description: "Screen-friendly pacing with clean lower-third captions and chapter scenes.", accent: "#7fd1ff", pacing: "steady", captionStyle: { font: "clean", size: "md", color: "#E8E9ED", bg: "box", animation: "fade", position: "bottom" }, look: "Natural", mood: "corporate", aspect: "16:9", features: { autoCut: true, captions: true, scenes: true, zooms: true, audio: true, music: true }, settings: { maxPauseMs: 500 } },
  { id: "podcast", name: "Podcast", description: "Two-speaker layouts, dissolves between speakers and minimal captions.", accent: "#b79cff", pacing: "calm", captionStyle: { font: "clean", size: "md", color: "#F2F2F2", bg: "none", animation: "fade", position: "bottom" }, look: "Studio Dim", mood: "chill", aspect: "16:9", features: { autoCut: true, captions: true, audio: true, music: true, color: true }, settings: { maxPauseMs: 700 } },
  { id: "gaming", name: "Gaming", description: "Snappy highlight cuts, glitch transitions and pixel-art captions.", accent: "#ff7ab6", pacing: "snappy", captionStyle: { font: "bold", size: "lg", color: "#FFE14D", bg: "box", animation: "pop", position: "top" }, look: "Vibrant", mood: "electronic", aspect: "16:9", features: { autoCut: true, captions: true, highlights: true, zooms: true, beatSync: true, music: true, color: true }, settings: { zoomAmount: 0.2 } },
  { id: "cinematic", name: "Cinematic", description: "Slow dissolves, letterbox-friendly framing and a filmic colour grade.", accent: "#7fd1ff", pacing: "calm", captionStyle: { font: "serif", size: "md", color: "#F4EDE4", bg: "none", animation: "fade", position: "bottom" }, look: "Teal & Orange", mood: "cinematic", aspect: "16:9", features: { autoCut: true, captions: true, color: true, music: true, broll: true }, settings: { maxPauseMs: 800, zoomAmount: 0.08 } },
  { id: "news", name: "News", description: "Lower-third captions, brisk pacing and steady framing.", accent: "#8ad9b8", pacing: "fast", captionStyle: { font: "clean", size: "md", color: "#0E1014", bg: "box", animation: "slide", position: "bottom" }, look: "Clean Broadcast", mood: "corporate", aspect: "16:9", features: { autoCut: true, captions: true, audio: true, color: true }, settings: {} },
  { id: "wedding", name: "Wedding", description: "Soft pastel grade, gentle zooms and elegant serif captions.", accent: "#f4a261", pacing: "calm", captionStyle: { font: "serif", size: "md", color: "#FFF7EC", bg: "none", animation: "fade", position: "bottom" }, look: "Soft Pastel", mood: "acoustic", aspect: "16:9", features: { autoCut: true, captions: true, color: true, music: true, broll: true, zooms: true }, settings: { zoomAmount: 0.06, maxPauseMs: 900 } },
  { id: "lecture", name: "Lecture", description: "Clear audio, chapter scenes and readable captions for long recordings.", accent: "#ffd166", pacing: "steady", captionStyle: { font: "clean", size: "md", color: "#FFFFFF", bg: "box", animation: "fade", position: "bottom" }, look: "Natural", mood: "lo-fi", aspect: "16:9", features: { autoCut: true, captions: true, scenes: true, audio: true, highlights: true }, settings: { maxPauseMs: 600 } },
  { id: "business", name: "Small business", description: "Product-forward B-roll, upbeat music and offer captions.", accent: "#ffb347", pacing: "fast", captionStyle: { font: "bold", size: "lg", color: "#FFFFFF", bg: "pill", animation: "pop", position: "bottom" }, look: "Vibrant", mood: "upbeat", aspect: "4:5", features: { autoCut: true, captions: true, broll: true, music: true, color: true, zooms: true }, settings: {} },
];

export function getTemplate(id: string): StyleTemplate {
  return STYLE_TEMPLATES.find((t) => t.id === id) ?? STYLE_TEMPLATES[0];
}

export interface ExportPreset {
  id: string;
  name: string;
  platform: string;
  aspect: Aspect;
  resolution: string;
  dims: string;
  maxSeconds?: number;
  hint: string;
}

export const PRESETS: ExportPreset[] = [
  { id: "youtube", name: "YouTube video", platform: "YouTube", aspect: "16:9", resolution: "1280 × 720", dims: "1280 × 720", hint: "Long-form, chapters kept" },
  { id: "youtube-shorts", name: "YouTube Shorts", platform: "YouTube", aspect: "9:16", resolution: "720 × 1280", dims: "720 × 1280", maxSeconds: 60, hint: "Speaker tracked, kept in frame" },
  { id: "instagram-reel", name: "Instagram Reel", platform: "Instagram", aspect: "9:16", resolution: "720 × 1280", dims: "720 × 1280", maxSeconds: 90, hint: "Safe zones for UI overlay" },
  { id: "tiktok", name: "TikTok", platform: "TikTok", aspect: "9:16", resolution: "720 × 1280", dims: "720 × 1280", maxSeconds: 180, hint: "Hook in the first 2 seconds" },
  { id: "whatsapp", name: "WhatsApp Status", platform: "WhatsApp", aspect: "9:16", resolution: "720 × 1280", dims: "720 × 1280", maxSeconds: 30, hint: "Under 30 seconds, small file" },
  { id: "square", name: "Square post", platform: "Instagram / LinkedIn", aspect: "1:1", resolution: "960 × 960", dims: "960 × 960", hint: "Feed-friendly square" },
];

export function getPreset(id: string): ExportPreset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}

export const LANGUAGES: { code: string; name: string }[] = [
  { code: "en", name: "English" },
  { code: "ta", name: "Tamil" },
  { code: "hi", name: "Hindi" },
  { code: "es", name: "Spanish" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "pt", name: "Portuguese" },
  { code: "ar", name: "Arabic" },
  { code: "zh", name: "Chinese" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "bn", name: "Bengali" },
  { code: "te", name: "Telugu" },
  { code: "mr", name: "Marathi" },
];

export function languageName(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.name ?? "English";
}

export interface ColorLook {
  name: string;
  exposure: number;
  contrast: number;
  saturation: number;
  temperature: number;
  filter: string;
  swatch: string;
}

export const LOOKS: ColorLook[] = [
  { name: "Natural", exposure: 0.03, contrast: 1.04, saturation: 1.02, temperature: 0, filter: "brightness(1.03) contrast(1.04) saturate(1.02)", swatch: "linear-gradient(135deg,#6b7280,#9ca3af)" },
  { name: "Teal & Orange", exposure: 0.02, contrast: 1.12, saturation: 1.08, temperature: 8, filter: "brightness(1.02) contrast(1.12) saturate(1.08) sepia(0.12) hue-rotate(-8deg)", swatch: "linear-gradient(135deg,#0f766e,#fb923c)" },
  { name: "Golden Hour", exposure: 0.08, contrast: 1.05, saturation: 1.1, temperature: 14, filter: "brightness(1.08) contrast(1.05) saturate(1.1) sepia(0.18)", swatch: "linear-gradient(135deg,#f59e0b,#fde68a)" },
  { name: "Cool Blue", exposure: 0, contrast: 1.08, saturation: 0.95, temperature: -12, filter: "brightness(1) contrast(1.08) saturate(0.95) hue-rotate(8deg)", swatch: "linear-gradient(135deg,#1e3a8a,#93c5fd)" },
  { name: "Vibrant", exposure: 0.05, contrast: 1.15, saturation: 1.3, temperature: 2, filter: "brightness(1.05) contrast(1.15) saturate(1.3)", swatch: "linear-gradient(135deg,#db2777,#facc15)" },
  { name: "Soft Pastel", exposure: 0.1, contrast: 0.95, saturation: 0.9, temperature: 4, filter: "brightness(1.1) contrast(0.95) saturate(0.9)", swatch: "linear-gradient(135deg,#fbcfe8,#a5f3fc)" },
  { name: "Noir", exposure: -0.05, contrast: 1.25, saturation: 0, temperature: 0, filter: "brightness(0.95) contrast(1.25) saturate(0)", swatch: "linear-gradient(135deg,#111827,#e5e7eb)" },
  { name: "Studio Dim", exposure: -0.02, contrast: 1.1, saturation: 1.05, temperature: -4, filter: "brightness(0.98) contrast(1.1) saturate(1.05)", swatch: "linear-gradient(135deg,#1f2937,#6b7280)" },
  { name: "Clean Broadcast", exposure: 0.06, contrast: 1.06, saturation: 1.05, temperature: 0, filter: "brightness(1.06) contrast(1.06) saturate(1.05)", swatch: "linear-gradient(135deg,#334155,#cbd5e1)" },
];

export function getLook(name: string): ColorLook {
  return LOOKS.find((l) => l.name === name) ?? LOOKS[0];
}

export const VOICES: { code: string; name: string; languages: string[] }[] = [
  { code: "aria", name: "Aria · warm", languages: ["en", "es", "fr", "de", "pt"] },
  { code: "noah", name: "Noah · deep", languages: ["en", "de", "es"] },
  { code: "meera", name: "Meera · natural", languages: ["hi", "en"] },
  { code: "kavin", name: "Kavin · clear", languages: ["ta", "en"] },
  { code: "sofia", name: "Sofía · bright", languages: ["es", "pt", "en"] },
  { code: "yuki", name: "Yuki · calm", languages: ["ja", "en"] },
];

export const ASPECTS: Aspect[] = ["16:9", "9:16", "1:1", "4:5"];

export function aspectRatio(aspect: Aspect): number {
  switch (aspect) {
    case "9:16":
      return 9 / 16;
    case "1:1":
      return 1;
    case "4:5":
      return 4 / 5;
    default:
      return 16 / 9;
  }
}

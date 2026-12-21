import type { Aspect, CaptionStyle, DubTrack, Edl, EdlSettings, Features, JobView, Sentence } from "@/lib/types";
import type { BrollAsset, StyleTemplate, MusicTrack, ExportPreset, ColorLook } from "@/lib/library";

export type { Aspect, CaptionStyle, DubTrack, Edl, EdlSettings, Features, JobView, Sentence, BrollAsset, StyleTemplate, MusicTrack, ExportPreset, ColorLook };

export type PanelKey = "auto" | "transcript" | "style" | "music" | "broll" | "dub";

export interface LibraryData {
  music: MusicTrack[];
  broll: BrollAsset[];
  templates: StyleTemplate[];
  presets: ExportPreset[];
  languages: { code: string; name: string }[];
  looks: { name: string; swatch: string; filter: string }[];
  voices: { code: string; name: string; languages: string[] }[];
}

export interface RebuildPatch {
  features?: Partial<Features>;
  settings?: Partial<EdlSettings>;
  aspect?: Aspect;
  captionStyle?: Partial<CaptionStyle>;
  look?: string;
  music?: string | null;
  musicVolume?: number;
  musicDuck?: boolean;
  audio?: Partial<Edl["audio"]>;
  background?: Partial<Edl["background"]>;
}

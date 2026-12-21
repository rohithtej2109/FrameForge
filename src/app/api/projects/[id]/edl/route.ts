import { eq } from "drizzle-orm";
import { json, err, readBody, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { ownedProject, saveEdlVersion, listVersions, versionSummary } from "@/lib/edl-store";
import { buildEdl, pacingMaxPause, type EdlInput } from "@/lib/pipeline";
import { MUSIC, getLook } from "@/lib/library";
import type { Aspect, CaptionStyle, Edl, Features, EdlSettings } from "@/lib/types";

interface Rebuild {
  settings?: Partial<EdlSettings>;
  features?: Partial<Features>;
  aspect?: Aspect;
  captionStyle?: Partial<CaptionStyle>;
  look?: string;
  music?: string | null;
  musicVolume?: number;
  musicDuck?: boolean;
  audio?: Partial<Edl["audio"]>;
  background?: Partial<Edl["background"]>;
}

/**
 * PATCH /api/projects/[id]/edl
 *  { rebuild: {...} }  -> re-run the edit decision engine with new style settings
 *  { edl }             -> store a manual edit (trims, splits, deletions) as a new version
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const p = await ownedProject(id, user.id);
    if (!p) return err("Project not found.", 404);
    const base = p.edl;
    if (!base || !p.analysis || !p.transcript) return err("Run the analysis before editing.", 409);
    const b = await readBody<{ edl?: Edl; rebuild?: Rebuild; label?: string }>(req);

    let next: Edl;
    let label = b.label ?? "Style updated";
    let source = "manual";

    if (b.rebuild) {
      const r = b.rebuild;
      const features: Features = { ...base.features, ...(r.features ?? {}) };
      if (features.reel) {
        features.tracking = true;
      }
      const settings: EdlSettings = { ...base.settings, ...(r.settings ?? {}) };
      if (r.settings?.pacing && r.settings.maxPauseMs === undefined) settings.maxPauseMs = pacingMaxPause(settings.pacing);
      const captionStyle: CaptionStyle = { ...base.captionStyle, ...(r.captionStyle ?? {}) };
      let music = base.music.id ? base.music : null;
      if (r.music !== undefined) {
        const m = r.music ? MUSIC.find((x) => x.id === r.music) : null;
        music = m ? { id: m.id, title: m.title, mood: m.mood, bpm: m.bpm, volume: base.music.volume || 0.35, duck: base.music.duck } : null;
      }
      if (music && r.musicVolume !== undefined) music = { ...music, volume: Math.max(0, Math.min(1, r.musicVolume)) };
      if (music && r.musicDuck !== undefined) music = { ...music, duck: !!r.musicDuck };
      const look = getLook(r.look ?? base.color.look);
      const aspect: Aspect = r.aspect ?? (features.reel ? "9:16" : base.aspect);
      const background = { ...base.background, ...(r.background ?? {}) };
      if (background.remove && background.replacement === "none") background.replacement = "blur";
      const input: EdlInput = {
        analysis: p.analysis,
        sentences: p.transcript,
        features,
        settings,
        aspect,
        captionStyle,
        look: look.name,
        music,
        audio: { ...base.audio, ...(r.audio ?? {}) },
        background,
        notes: base.notes,
        version: base.version + 1,
      };
      next = buildEdl(input);
      source = "automation";
    } else if (b.edl && Array.isArray(b.edl.clips)) {
      const clips = [...b.edl.clips]
        .filter((c) => c && typeof c.start === "number" && typeof c.end === "number" && c.end > c.start)
        .sort((a, b2) => a.start - b2.start)
        .map((c, i) => ({ ...c, id: c.id || `c${i + 1}`, start: Math.round(c.start * 1000) / 1000, end: Math.round(c.end * 1000) / 1000 }));
      if (!clips.length) return err("The timeline needs at least one clip.");
      const duration = Math.round(clips.reduce((a, c) => a + c.end - c.start, 0) * 100) / 100;
      next = { ...base, ...b.edl, clips, duration, version: base.version + 1 };
      if (!next.captions) next.captions = base.captions;
      label = b.label ?? "Manual edit";
    } else {
      return err("Send either a rebuild request or an edited EDL.");
    }

    const { historyIndex } = await saveEdlVersion(p.id, next, label, source);
    const versions = (await listVersions(p.id)).map(versionSummary);
    await db.update(projects).set({ updatedAt: new Date() }).where(eq(projects.id, p.id));
    return json({ edl: next, historyIndex, versions });
  });
}

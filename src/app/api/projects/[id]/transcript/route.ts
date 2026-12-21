import { eq } from "drizzle-orm";
import { json, err, readBody, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { ownedProject, saveEdlVersion, listVersions, versionSummary } from "@/lib/edl-store";
import { buildEdl } from "@/lib/pipeline";
import type { Sentence } from "@/lib/types";

/** Edit by text: the client sends the edited sentence list and the EDL is rebuilt from it. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const p = await ownedProject(id, user.id);
    if (!p) return err("Project not found.", 404);
    if (!p.edl || !p.analysis) return err("Run the analysis before editing the transcript.", 409);
    const b = await readBody<{ sentences?: Partial<Sentence>[] }>(req);
    if (!Array.isArray(b.sentences)) return err("sentences must be an array.");
    const sentences: Sentence[] = b.sentences.map((s, i) => ({
      id: s.id ?? `s${i + 1}`,
      text: String(s.text ?? ""),
      start: Number(s.start) || 0,
      end: Number(s.end) || 0,
      words: Array.isArray(s.words) ? s.words : [],
      kind: s.kind === "filler" || s.kind === "retake" ? s.kind : "speech",
      deleted: !!s.deleted,
      score: Number(s.score) || 0.5,
      tags: Array.isArray(s.tags) ? s.tags : [],
    }));
    const base = p.edl;
    const next = buildEdl({
      analysis: p.analysis,
      sentences,
      features: base.features,
      settings: base.settings,
      aspect: base.aspect,
      captionStyle: base.captionStyle,
      look: base.color.look,
      music: base.music.id ? base.music : null,
      audio: base.audio,
      background: base.background,
      notes: base.notes,
      version: base.version + 1,
    });
    await db.update(projects).set({ transcript: sentences }).where(eq(projects.id, p.id));
    const { historyIndex } = await saveEdlVersion(p.id, next, "Transcript edited", "transcript");
    const versions = (await listVersions(p.id)).map(versionSummary);
    return json({ edl: next, transcript: sentences, historyIndex, versions });
  });
}

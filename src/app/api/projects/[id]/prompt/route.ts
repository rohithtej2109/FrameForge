import { eq } from "drizzle-orm";
import { json, err, readBody, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { ownedProject, saveEdlVersion, listVersions, versionSummary } from "@/lib/edl-store";
import { parsePrompt, applyPatch } from "@/lib/pipeline";

/** Prompt-based editing: "make it fast-paced with bold captions and lo-fi music". */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const p = await ownedProject(id, user.id);
    if (!p) return err("Project not found.", 404);
    if (!p.edl || !p.analysis || !p.transcript) return err("Run the analysis before using prompts.", 409);
    const b = await readBody<{ prompt?: string }>(req);
    const prompt = (b.prompt ?? "").trim().slice(0, 500);
    if (prompt.length < 3) return err("Describe the edit you want first.");
    const patch = parsePrompt(prompt);
    const next = applyPatch({ edl: p.edl, analysis: p.analysis, sentences: p.transcript, patch });
    await db.update(projects).set({ prompt, aspect: next.aspect, updatedAt: new Date() }).where(eq(projects.id, p.id));
    const { historyIndex } = await saveEdlVersion(p.id, next, `Prompt · "${prompt.slice(0, 60)}${prompt.length > 60 ? "…" : ""}"`, "prompt");
    const versions = (await listVersions(p.id)).map(versionSummary);
    return json({ edl: next, notes: patch.notes, historyIndex, versions });
  });
}

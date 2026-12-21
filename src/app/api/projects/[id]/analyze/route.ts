import { eq } from "drizzle-orm";
import { json, err, readBody, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { ownedProject } from "@/lib/edl-store";
import { createJob, ANALYSIS_STEPS, tickJobById } from "@/lib/jobs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const p = await ownedProject(id, user.id);
    if (!p) return err("Project not found.", 404);
    const b = await readBody<{ template?: string; language?: string; prompt?: string }>(req);
    const template = b.template || p.template || "vlog";
    const language = b.language || p.language || "en";
    const prompt = (b.prompt ?? p.prompt ?? "").slice(0, 500);
    await db.update(projects).set({ template, language, prompt, status: "analyzing", updatedAt: new Date() }).where(eq(projects.id, p.id));
    const job = await createJob({ userId: user.id, projectId: p.id, type: "analysis", steps: ANALYSIS_STEPS, payload: { template, language, prompt } });
    const view = await tickJobById(job.id, user.id);
    return json({ job: view }, 202);
  });
}

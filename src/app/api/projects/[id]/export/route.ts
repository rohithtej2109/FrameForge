import { eq } from "drizzle-orm";
import { json, err, readBody, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { projects, exportsTable } from "@/db/schema";
import { ownedProject } from "@/lib/edl-store";
import { createJob, RENDER_STEPS, tickJobById } from "@/lib/jobs";
import { getPreset } from "@/lib/library";
import { exportSummary } from "@/lib/project-dto";
import { resumeInterruptedRenders } from "@/lib/render";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const p = await ownedProject(id, user.id);
    if (!p) return err("Project not found.", 404);
    await resumeInterruptedRenders();
    const rows = await db.select().from(exportsTable).where(eq(exportsTable.projectId, p.id)).orderBy(exportsTable.createdAt);
    return json({ exports: rows.map(exportSummary) });
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const p = await ownedProject(id, user.id);
    if (!p) return err("Project not found.", 404);
    if (!p.edl) return err("Finish the edit before exporting.", 409);
    const b = await readBody<{ preset?: string }>(req);
    const preset = getPreset(b.preset ?? "youtube");
    if (preset.maxSeconds && p.edl.duration > preset.maxSeconds) {
      return err(`${preset.name} allows up to ${preset.maxSeconds} seconds. Enable Highlight cut or trim the timeline first.`, 422);
    }
    await db.update(projects).set({ status: "rendering", updatedAt: new Date() }).where(eq(projects.id, p.id));
    const job = await createJob({ userId: user.id, projectId: p.id, type: "render", steps: RENDER_STEPS, payload: { preset: preset.id, edl: p.edl } });
    const view = await tickJobById(job.id, user.id);
    return json({ job: view }, 202);
  });
}

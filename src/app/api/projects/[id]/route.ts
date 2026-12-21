import { eq } from "drizzle-orm";
import { json, err, readBody, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { projects, exportsTable } from "@/db/schema";
import { listVersions, ownedProject } from "@/lib/edl-store";
import { projectDetail, projectSummary } from "@/lib/project-dto";
import { tickActiveJobs } from "@/lib/jobs";
import { resumeInterruptedRenders } from "@/lib/render";
import type { Aspect } from "@/lib/types";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const p = await ownedProject(id, user.id);
    if (!p) return err("Project not found.", 404);
    void resumeInterruptedRenders().catch(() => undefined);
    const active = await tickActiveJobs(user.id);
    const job = active.find((j) => j.projectId === p.id) ?? null;
    const [fresh] = await db.select().from(projects).where(eq(projects.id, p.id)).limit(1);
    const versions = await listVersions(p.id);
    const exps = await db.select().from(exportsTable).where(eq(exportsTable.projectId, p.id)).orderBy(exportsTable.createdAt);
    return json({ project: projectDetail(fresh ?? p, versions, exps, job) });
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const p = await ownedProject(id, user.id);
    if (!p) return err("Project not found.", 404);
    const b = await readBody<{ title?: string; description?: string; mode?: "simple" | "pro"; isStarred?: boolean; aspect?: Aspect }>(req);
    const patch: Partial<typeof projects.$inferInsert> = { updatedAt: new Date() };
    if (b.title !== undefined) patch.title = b.title.trim() || p.title;
    if (b.description !== undefined) patch.description = b.description;
    if (b.mode === "simple" || b.mode === "pro") patch.mode = b.mode;
    if (typeof b.isStarred === "boolean") patch.isStarred = b.isStarred;
    if (b.aspect) patch.aspect = b.aspect;
    const [updated] = await db.update(projects).set(patch).where(eq(projects.id, p.id)).returning();
    return json({ project: projectSummary(updated, null) });
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const p = await ownedProject(id, user.id);
    if (!p) return err("Project not found.", 404);
    await db.delete(projects).where(eq(projects.id, p.id));
    return json({ ok: true });
  });
}

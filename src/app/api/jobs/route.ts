import { eq, inArray } from "drizzle-orm";
import { json, err, readBody, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { jobs, projects, exportsTable } from "@/db/schema";
import { tickJobById, tickActiveJobs, createJob, batchSteps } from "@/lib/jobs";
import { getPreset } from "@/lib/library";

export async function GET(req: Request) {
  return guard(async () => {
    const user = await requireUser();
    const url = new URL(req.url);
    const ids = url.searchParams.get("ids");
    if (ids) {
      const out = [];
      for (const id of ids.split(",").filter(Boolean)) {
        const v = await tickJobById(id, user.id);
        if (v) out.push(v);
      }
      return json({ jobs: out });
    }
    const active = await tickActiveJobs(user.id);
    return json({ jobs: active });
  });
}

/** Batch processing: apply a template + export preset to many projects at once. */
export async function POST(req: Request) {
  return guard(async () => {
    const user = await requireUser();
    const b = await readBody<{ projectIds?: string[]; preset?: string; template?: string }>(req);
    const ids = (b.projectIds ?? []).filter(Boolean);
    if (!ids.length) return err("Select at least one project.");
    if (ids.length > 20) return err("Batch up to 20 projects at a time.");
    const owned = await db.select({ id: projects.id }).from(projects).where(inArray(projects.id, ids));
    if (owned.length !== ids.length) return err("Some projects could not be found.", 404);
    const preset = getPreset(b.preset ?? "instagram-reel");
    const job = await createJob({
      userId: user.id,
      type: "batch",
      steps: batchSteps(ids.length),
      payload: { projectIds: ids, preset: preset.id, template: b.template ?? "" },
    });
    await db.update(projects).set({ status: "analyzing", updatedAt: new Date() }).where(inArray(projects.id, ids));
    return json({ job: { id: job.id, status: job.status, type: job.type, projectId: null } }, 202);
  });
}

export async function DELETE(_req: Request) {
  return guard(async () => {
    const user = await requireUser();
    await db.delete(jobs).where(eq(jobs.userId, user.id));
    await db.delete(exportsTable).where(eq(exportsTable.projectId, ""));
    return json({ ok: true });
  });
}

import { desc, eq } from "drizzle-orm";
import { json, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { projects, jobs } from "@/db/schema";
import { tickActiveJobs } from "@/lib/jobs";
import { projectSummary } from "@/lib/project-dto";
import { STYLE_TEMPLATES, PRESETS } from "@/lib/library";

export const dynamic = "force-dynamic";

/** Projects available for batch editing plus previous batch jobs. */
export async function GET() {
  return guard(async () => {
    const user = await requireUser();
    const active = await tickActiveJobs(user.id);
    const running = active.filter((j) => j.status === "running");
    const rows = await db.select().from(projects).where(eq(projects.userId, user.id)).orderBy(desc(projects.updatedAt));
    const history = await db.select().from(jobs).where(eq(jobs.userId, user.id)).orderBy(desc(jobs.startedAt)).limit(60);
    const batch = history
      .filter((j) => j.type === "batch")
      .slice(0, 6)
      .map((j) => ({
        id: j.id,
        status: j.status,
        progress: j.progress,
        stage: j.stage,
        startedAt: j.startedAt.toISOString(),
        count: ((j.payload?.projectIds as string[]) ?? []).length,
        preset: String(j.payload?.preset ?? ""),
      }));
    return json({
      projects: rows.map((p) => projectSummary(p, running.find((j) => j.projectId === p.id) ?? null)),
      history: batch,
      presets: PRESETS,
      templates: STYLE_TEMPLATES.map((t) => ({ id: t.id, name: t.name, accent: t.accent })),
    });
  });
}

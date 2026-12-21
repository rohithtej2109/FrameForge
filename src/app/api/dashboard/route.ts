import { desc, eq, and, gte, count } from "drizzle-orm";
import { json, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { projects, exportsTable } from "@/db/schema";
import { tickActiveJobs, recentJobs } from "@/lib/jobs";
import { projectSummary } from "@/lib/project-dto";

export const dynamic = "force-dynamic";

/** Everything the dashboard needs in one authenticated request. */
export async function GET() {
  return guard(async () => {
    const user = await requireUser();
    const active = await tickActiveJobs(user.id);
    const running = active.filter((j) => j.status === "running");
    const rows = await db.select().from(projects).where(eq(projects.userId, user.id)).orderBy(desc(projects.updatedAt));
    const jobs = await recentJobs(user.id, 9);
    const titles = new Map(rows.map((p) => [p.id, p.title]));
    const monthStart = new Date();
    monthStart.setDate(1);
    const [{ c: exportCount }] = await db
      .select({ c: count() })
      .from(exportsTable)
      .innerJoin(projects, eq(exportsTable.projectId, projects.id))
      .where(and(eq(projects.userId, user.id), gte(exportsTable.createdAt, monthStart)));
    return json({
      userName: user.name,
      projects: rows.map((p) => projectSummary(p, running.find((j) => j.projectId === p.id) ?? null)),
      activity: jobs.map((j) => ({ ...j, projectTitle: j.projectId ? (titles.get(j.projectId) ?? "Project") : "Multiple projects" })),
      stats: {
        projects: rows.length,
        ready: rows.filter((p) => p.status === "ready").length,
        processing: running.length,
        exports: Number(exportCount),
        savedSeconds: rows.reduce((a, p) => a + (p.edl ? Math.max(0, p.duration - p.edl.duration) : 0), 0),
      },
    });
  });
}

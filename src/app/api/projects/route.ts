import { eq, desc } from "drizzle-orm";
import { json, err, readBody, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { tickActiveJobs } from "@/lib/jobs";
import { projectSummary } from "@/lib/project-dto";
import type { Aspect } from "@/lib/types";
import { ASPECTS } from "@/lib/library";

export async function GET() {
  return guard(async () => {
    const user = await requireUser();
    const active = await tickActiveJobs(user.id);
    const running = active.filter((j) => j.status === "running");
    const rows = await db.select().from(projects).where(eq(projects.userId, user.id)).orderBy(desc(projects.updatedAt));
    return json({ projects: rows.map((p) => projectSummary(p, running.find((j) => j.projectId === p.id) ?? null)) });
  });
}

export async function POST(req: Request) {
  return guard(async () => {
    const user = await requireUser();
    const b = await readBody<{
      title?: string;
      description?: string;
      template?: string;
      aspect?: Aspect;
      mode?: "simple" | "pro";
      sourceUrl?: string;
      sourceName?: string;
      poster?: string;
      duration?: number;
      sizeBytes?: number;
      language?: string;
      prompt?: string;
      tags?: string[];
    }>(req);
    const title = (b.title ?? "").trim() || "Untitled project";
    const sourceUrl = b.sourceUrl ?? "";
    if (!sourceUrl) return err("Add a video to start a project.");
    const aspect: Aspect = b.aspect && ASPECTS.includes(b.aspect) ? b.aspect : (user.preferences.defaultAspect ?? "16:9");
    const [p] = await db
      .insert(projects)
      .values({
        userId: user.id,
        title,
        description: b.description ?? "",
        template: b.template || user.preferences.defaultTemplate || "vlog",
        aspect,
        mode: b.mode ?? "simple",
        sourceUrl,
        sourceName: b.sourceName ?? "upload.mp4",
        poster: b.poster ?? "",
        duration: Number(b.duration) > 0 ? Number(b.duration) : 60,
        sizeBytes: Number(b.sizeBytes) || 0,
        language: b.language ?? "en",
        prompt: (b.prompt ?? "").slice(0, 500),
        tags: b.tags ?? [],
      })
      .returning();
    return json({ project: projectSummary(p, null) }, 201);
  });
}

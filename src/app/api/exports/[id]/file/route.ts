import { eq } from "drizzle-orm";
import path from "path";
import { json, err, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { exportsTable, projects } from "@/db/schema";
import { serveFile } from "@/lib/serve-file";
import { exportFilePath } from "@/lib/render";

/** Streams the rendered MP4 of an export (with Range support, so it can be previewed and downloaded). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser(req);
    const { id } = await params;
    if (!/^[\w-]+$/.test(id)) return err("Invalid export id.", 400);
    const rows = await db
      .select({ exp: exportsTable, owner: projects.userId })
      .from(exportsTable)
      .innerJoin(projects, eq(exportsTable.projectId, projects.id))
      .where(eq(exportsTable.id, id))
      .limit(1);
    const r = rows[0];
    if (!r || r.owner !== user.id) return err("Export not found.", 404);
    if (r.exp.status !== "completed" || !r.exp.fileName.endsWith(".mp4")) return err("This export has no video file yet.", 404);
    return serveFile(req, path.normalize(exportFilePath(id)));
  });
}

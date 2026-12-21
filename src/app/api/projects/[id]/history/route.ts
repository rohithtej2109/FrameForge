import { eq } from "drizzle-orm";
import { json, err, readBody, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { ownedProject, listVersions, versionSummary } from "@/lib/edl-store";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const p = await ownedProject(id, user.id);
    if (!p) return err("Project not found.", 404);
    const versions = (await listVersions(p.id)).map(versionSummary);
    return json({ versions, historyIndex: p.historyIndex });
  });
}

/** Undo / redo / restore a specific version. Moves the history pointer without creating a new version. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const p = await ownedProject(id, user.id);
    if (!p) return err("Project not found.", 404);
    const b = await readBody<{ action?: "undo" | "redo"; versionId?: string }>(req);
    const versions = await listVersions(p.id);
    const hi = p.historyIndex;
    let target: number;
    if (b.versionId) {
      target = versions.findIndex((v) => v.id === b.versionId);
      if (target < 0) return err("Version not found.", 404);
    } else {
      target = b.action === "redo" ? hi + 1 : hi - 1;
      if (target < 0) return err("Nothing to undo.");
      if (target >= versions.length) return err("Nothing to redo.");
    }
    const v = versions[target];
    await db.update(projects).set({ edl: v.edl, historyIndex: target, updatedAt: new Date() }).where(eq(projects.id, p.id));
    return json({ edl: v.edl, historyIndex: target, label: v.label, versions: versions.map(versionSummary) });
  });
}

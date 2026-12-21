import { eq, asc, inArray, and } from "drizzle-orm";
import { db } from "@/db";
import { projects, edlVersions, type EdlVersionRow, type ProjectRow } from "@/db/schema";
import type { Edl } from "./types";

export async function listVersions(projectId: string): Promise<EdlVersionRow[]> {
  if (!isUuid(projectId)) return [];
  return db
    .select()
    .from(edlVersions)
    .where(eq(edlVersions.projectId, projectId))
    .orderBy(asc(edlVersions.createdAt), asc(edlVersions.id));
}

/**
 * Appends a new EDL version, truncating any redo branch, and stores it as the
 * project's current edit. Returns the new history index.
 */
export async function saveEdlVersion(projectId: string, edl: Edl, label: string, source: string): Promise<{ historyIndex: number; total: number }> {
  const [p] = await db.select({ hi: projects.historyIndex }).from(projects).where(eq(projects.id, projectId));
  if (!p) throw new Error("Project not found");
  const hi = p.hi ?? -1;
  const versions = await listVersions(projectId);
  if (versions.length - 1 > hi) {
    await db.delete(edlVersions).where(inArray(edlVersions.id, versions.slice(hi + 1).map((v) => v.id)));
  }
  await db.insert(edlVersions).values({ projectId, label, source, edl });
  const remaining = await listVersions(projectId);
  let index = hi + 1;
  if (remaining.length > 40) {
    await db.delete(edlVersions).where(inArray(edlVersions.id, remaining.slice(0, remaining.length - 40).map((v) => v.id)));
    index = 39;
  }
  await db.update(projects).set({ edl, historyIndex: index, updatedAt: new Date() }).where(eq(projects.id, projectId));
  return { historyIndex: index, total: Math.min(remaining.length, 40) };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(id: string): boolean {
  return UUID.test(id);
}

export async function ownedProject(id: string, userId: string): Promise<ProjectRow | null> {
  if (!isUuid(id)) return null;
  const rows = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.userId, userId))).limit(1);
  return rows[0] ?? null;
}

export function versionSummary(v: EdlVersionRow) {
  return {
    id: v.id,
    label: v.label,
    source: v.source,
    createdAt: v.createdAt.toISOString(),
    duration: v.edl.duration,
    clips: v.edl.clips.length,
    captions: v.edl.captions.length,
  };
}

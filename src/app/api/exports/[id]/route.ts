import { eq } from "drizzle-orm";
import { json, err, guard, requireUser, slug } from "@/lib/http";
import { db } from "@/db";
import { exportsTable, projects } from "@/db/schema";
import { getPreset } from "@/lib/library";
import { listVersions } from "@/lib/edl-store";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser(req);
    const { id } = await params;
    const rows = await db
      .select({ exp: exportsTable, project: projects })
      .from(exportsTable)
      .innerJoin(projects, eq(exportsTable.projectId, projects.id))
      .where(eq(exportsTable.id, id))
      .limit(1);
    const r = rows[0];
    if (!r || r.project.userId !== user.id) return err("Export not found.", 404);
    const preset = getPreset(r.exp.preset);
    const bundle = {
      format: "montage-edl/1",
      project: { id: r.project.id, title: r.project.title, source: r.project.sourceName, duration: r.project.duration },
      export: { preset: preset.id, platform: preset.platform, resolution: preset.resolution, dimensions: preset.dims, fileName: r.exp.fileName },
      edl: r.project.edl,
      versions: (await listVersions(r.project.id)).length,
    };
    // ASCII-only fallback name for older clients, plus the UTF-8 encoded real title (RFC 5987),
    // so titles in Tamil, Hindi, etc. download correctly instead of breaking the header.
    const ascii = `${slug(r.project.title)}-${preset.id}.edl.json`;
    const utf8 = encodeURIComponent(`${r.project.title}-${preset.id}.edl.json`);
    return new Response(JSON.stringify(bundle, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`,
      },
    });
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const rows = await db
      .select({ exp: exportsTable, project: projects })
      .from(exportsTable)
      .innerJoin(projects, eq(exportsTable.projectId, projects.id))
      .where(eq(exportsTable.id, id))
      .limit(1);
    const r = rows[0];
    if (!r || r.project.userId !== user.id) return err("Export not found.", 404);
    await db.delete(exportsTable).where(eq(exportsTable.id, id));
    return json({ ok: true });
  });
}

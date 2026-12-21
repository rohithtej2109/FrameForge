import { eq } from "drizzle-orm";
import fs from "fs/promises";
import path from "path";
import { json, err, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { UPLOAD_ROOT } from "@/lib/uploads";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const rows = await db.select().from(mediaAssets).where(eq(mediaAssets.id, id)).limit(1);
    const a = rows[0];
    if (!a || a.userId !== user.id) return err("Asset not found.", 404);
    await db.delete(mediaAssets).where(eq(mediaAssets.id, id));
    const rel = a.url.replace("/api/media/file/", "");
    if (rel && !rel.startsWith("seed/") && /^[\w.-]+$/.test(rel)) {
      await fs.unlink(path.join(UPLOAD_ROOT, rel)).catch(() => undefined);
    }
    return json({ ok: true });
  });
}

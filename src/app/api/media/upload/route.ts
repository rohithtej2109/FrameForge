import { randomBytes } from "crypto";
import fs from "fs/promises";
import path from "path";
import { UPLOAD_ROOT, MAX_UPLOAD_BYTES } from "@/lib/uploads";
import { json, err, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { mediaAssets } from "@/db/schema";


export async function POST(req: Request) {
  return guard(async () => {
    const user = await requireUser();
    const form = await req.formData().catch(() => null);
    if (!form) return err("Upload a file using multipart form-data.");
    const file = form.get("file");
    if (!(file instanceof File)) return err("No file received.");
    const kind = file.type.split("/")[0];
    if (!["video", "image", "audio"].includes(kind)) return err("Only video, image and audio files are supported.");
    if (file.size > MAX_UPLOAD_BYTES) return err("File is larger than 250 MB.");
    const buf = Buffer.from(await file.arrayBuffer());
    const ext = path.extname(file.name || "").toLowerCase().slice(0, 8) || (kind === "video" ? ".mp4" : kind === "image" ? ".jpg" : ".mp3");
    const stored = `${Date.now()}-${randomBytes(4).toString("hex")}${ext}`;
    await fs.mkdir(UPLOAD_ROOT, { recursive: true });
    await fs.writeFile(path.join(UPLOAD_ROOT, stored), buf);
    const duration = Number(form.get("duration") ?? 0) || 0;
    const [asset] = await db
      .insert(mediaAssets)
      .values({
        userId: user.id,
        name: file.name || stored,
        type: kind,
        url: `/api/media/file/${stored}`,
        mime: file.type,
        sizeBytes: file.size,
        duration,
        tags: [],
      })
      .returning();
    return json({ asset }, 201);
  });
}

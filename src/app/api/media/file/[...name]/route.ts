import fs from "fs/promises";
import path from "path";
import { err, guard, requireUser } from "@/lib/http";
import { UPLOAD_ROOT } from "@/lib/uploads";

const MIME: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
};

export async function GET(req: Request, { params }: { params: Promise<{ name: string[] }> }) {
  return guard(async () => {
    await requireUser(req);
    const { name } = await params;
    const rel = name.join("/");
    if (!/^[\w./-]+$/.test(rel) || rel.includes("..")) return err("Invalid path.", 400);
    const full = path.join(UPLOAD_ROOT, rel);
    let stat;
    try {
      stat = await fs.stat(full);
    } catch {
      return err("File not found.", 404);
    }
    const type = MIME[path.extname(rel).toLowerCase()] ?? "application/octet-stream";
    const headers: Record<string, string> = {
      "Content-Type": type,
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=3600",
    };
    const range = req.headers.get("range");
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = 0;
      let end = stat.size - 1;
      if (m) {
        if (m[1]) start = parseInt(m[1], 10);
        if (m[2]) end = m[1] ? parseInt(m[2], 10) : stat.size - 1;
        if (!m[1] && m[2]) {
          start = Math.max(0, stat.size - parseInt(m[2], 10));
        }
      }
      start = Math.max(0, Math.min(start, stat.size - 1));
      end = Math.max(start, Math.min(end, stat.size - 1));
      const fh = await fs.open(full, "r");
      const buf = Buffer.alloc(end - start + 1);
      await fh.read(buf, 0, buf.length, start);
      await fh.close();
      return new Response(new Uint8Array(buf), {
        status: 206,
        headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${stat.size}`, "Content-Length": String(buf.length) },
      });
    }
    const data = await fs.readFile(full);
    return new Response(new Uint8Array(data), { headers: { ...headers, "Content-Length": String(stat.size) } });
  });
}

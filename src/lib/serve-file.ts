import fs from "fs/promises";
import path from "path";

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

/** Serves a local file with HTTP Range support (needed for seeking video and audio). */
export async function serveFile(req: Request, filePath: string): Promise<Response> {
  let stat;
  try {
    stat = await fs.stat(filePath);
  } catch {
    return Response.json({ message: "File not found." }, { status: 404 });
  }
  const type = MIME[path.extname(filePath).toLowerCase()] ?? "application/octet-stream";
  const headers: Record<string, string> = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  };
  const range = req.headers.get("range");
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = 0;
    let end = stat.size - 1;
    if (m) {
      if (m[1]) start = parseInt(m[1], 10);
      if (m[2]) end = m[1] ? parseInt(m[2], 10) : stat.size - 1;
      if (!m[1] && m[2]) start = Math.max(0, stat.size - parseInt(m[2], 10));
    }
    start = Math.max(0, Math.min(start, Math.max(0, stat.size - 1)));
    end = Math.max(start, Math.min(end, stat.size - 1));
    const fh = await fs.open(filePath, "r");
    try {
      const buf = Buffer.alloc(end - start + 1);
      await fh.read(buf, 0, buf.length, start);
      return new Response(new Uint8Array(buf), {
        status: 206,
        headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${stat.size}`, "Content-Length": String(buf.length) },
      });
    } finally {
      await fh.close();
    }
  }
  const data = await fs.readFile(filePath);
  return new Response(new Uint8Array(data), { headers: { ...headers, "Content-Length": String(stat.size) } });
}

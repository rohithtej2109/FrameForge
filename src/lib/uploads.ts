import path from "path";

export const UPLOAD_ROOT = path.join(process.cwd(), ".data", "uploads");
export const MAX_UPLOAD_BYTES = 250 * 1024 * 1024;

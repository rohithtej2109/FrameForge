import { getLook } from "@/lib/library";
import type { ColorLook } from "@/lib/library";

export { faceAt, tlToSource, zoomAt } from "@/lib/pipeline";

/** Colour look that also works for EDLs saved with an unknown look name. */
export function getLookSafe(name: string): ColorLook {
  return getLook(name);
}

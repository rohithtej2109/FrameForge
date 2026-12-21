import { eq } from "drizzle-orm";
import { json, guard, requireUser } from "@/lib/http";
import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { MUSIC, BROLL, STYLE_TEMPLATES, PRESETS, LANGUAGES, LOOKS, VOICES, MOODS, ASPECTS } from "@/lib/library";

export async function GET() {
  return guard(async () => {
    const user = await requireUser();
    const assets = await db.select().from(mediaAssets).where(eq(mediaAssets.userId, user.id));
    return json({
      music: MUSIC,
      broll: BROLL,
      templates: STYLE_TEMPLATES,
      presets: PRESETS,
      languages: LANGUAGES,
      looks: LOOKS.map(({ name, swatch, filter }) => ({ name, swatch, filter })),
      voices: VOICES,
      moods: MOODS,
      aspects: ASPECTS,
      assets,
    });
  });
}

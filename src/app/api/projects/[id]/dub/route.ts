import { json, err, readBody, guard, requireUser } from "@/lib/http";
import { ownedProject } from "@/lib/edl-store";
import { createJob, DUB_STEPS, tickJobById } from "@/lib/jobs";
import { VOICES } from "@/lib/library";

/** AI voice-over / translation dubbing job. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireUser();
    const { id } = await params;
    const p = await ownedProject(id, user.id);
    if (!p) return err("Project not found.", 404);
    if (!p.transcript) return err("Transcribe the video before adding a voice-over.", 409);
    const b = await readBody<{ language?: string; voice?: string }>(req);
    const voice = VOICES.find((v) => v.code === b.voice) ?? VOICES[0];
    const language = b.language && voice.languages.includes(b.language) ? b.language : voice.languages[0];
    const job = await createJob({ userId: user.id, projectId: p.id, type: "dub", steps: DUB_STEPS, payload: { language, voice: voice.code } });
    const view = await tickJobById(job.id, user.id);
    return json({ job: view }, 202);
  });
}

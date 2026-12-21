import { eq, inArray, and } from "drizzle-orm";
import fs from "fs/promises";
import path from "path";
import { db } from "@/db";
import { jobs, projects, exportsTable, edlVersions, type JobRow } from "@/db/schema";
import type { Aspect, Edl, JobStep, JobView } from "./types";
import { generateAnalysis, templateEdl } from "./pipeline";
import { getPreset, getTemplate, VOICES, languageName } from "./library";
import { saveEdlVersion } from "./edl-store";
import { slug } from "./http";
import { renderExport, rendererAvailable, outputSize } from "./render";

export const ANALYSIS_STEPS: JobStep[] = [
  { key: "proxy", label: "Generating low-resolution proxy", ms: 1000 },
  { key: "transcribe", label: "Transcribing speech · Whisper (auto-detect language)", ms: 2400 },
  { key: "silence", label: "Detecting silences, filler words and retakes", ms: 1000 },
  { key: "scenes", label: "Splitting footage into labelled scenes", ms: 900 },
  { key: "faces", label: "Tracking faces and active speaker", ms: 1000 },
  { key: "beats", label: "Detecting beats and music energy", ms: 600 },
  { key: "highlights", label: "Scoring highlight moments", ms: 700 },
  { key: "edl", label: "Building the edit decision list", ms: 700 },
];

export const RENDER_STEPS: JobStep[] = [
  { key: "frames", label: "Rendering frames from proxies to full resolution", ms: 1800 },
  { key: "captions", label: "Burning in styled captions", ms: 1400 },
  { key: "audio", label: "Mixing audio · ducking music under speech", ms: 1200 },
  { key: "encode", label: "Encoding H.264 with colour grade", ms: 2200 },
  { key: "final", label: "Finalising and uploading", ms: 700 },
];

export const DUB_STEPS: JobStep[] = [
  { key: "vocals", label: "Separating vocals from the mix", ms: 1200 },
  { key: "translate", label: "Translating the transcript", ms: 1500 },
  { key: "voice", label: "Synthesising the AI voice", ms: 1800 },
  { key: "timing", label: "Timing the dub to the speaker", ms: 900 },
  { key: "mix", label: "Mixing the dub track", ms: 800 },
];

export function batchSteps(n: number): JobStep[] {
  return [
    { key: "collect", label: "Collecting projects and settings", ms: 700 },
    ...Array.from({ length: n }, (_, i) => ({ key: `item${i}`, label: `Applying preset to project ${i + 1} of ${n}`, ms: 1400 })),
    { key: "finalize", label: "Saving new versions", ms: 600 },
  ];
}

export function scaleSteps(steps: JobStep[], factor: number): JobStep[] {
  return steps.map((s) => ({ ...s, ms: Math.round(s.ms * factor) }));
}

export async function createJob(input: {
  userId: string;
  projectId?: string | null;
  type: string;
  steps: JobStep[];
  payload?: Record<string, unknown>;
  startOffsetMs?: number;
}): Promise<JobRow> {
  const start = new Date(Date.now() + (input.startOffsetMs ?? 0));
  const [row] = await db
    .insert(jobs)
    .values({
      userId: input.userId,
      projectId: input.projectId ?? null,
      type: input.type,
      status: "running",
      steps: input.steps,
      stepIndex: 0,
      stepStartedAt: start,
      startedAt: start,
      stage: input.steps[0]?.label ?? "",
      payload: input.payload ?? {},
    })
    .returning();
  // Progress is driven by the clock, but completion also needs someone to look at the
  // job. Schedule that look so every job finishes on its own, even with no page open.
  const total = input.steps.reduce((a, s) => a + s.ms, 0) + (input.startOffsetMs ?? 0);
  const timer = setTimeout(() => {
    void tickJobById(row.id, input.userId).catch(() => undefined);
  }, total + 400);
  if (typeof timer === "object" && timer && "unref" in timer) (timer as { unref: () => void }).unref();
  return row;
}

function toView(row: JobRow, override: Partial<{ progress: number; stage: string; stepIndex: number }> = {}): JobView {
  const idx = override.stepIndex ?? row.stepIndex;
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    progress: override.progress ?? row.progress,
    stage: override.stage ?? row.stage,
    steps: (row.steps ?? []).map((s, i) => ({ key: s.key, label: s.label, state: i < idx ? "done" : i === idx && row.status !== "completed" ? "running" : row.status === "completed" ? "done" : "pending" })),
    projectId: row.projectId,
    result: row.result ?? null,
    error: row.error ?? null,
    createdAt: row.startedAt.toISOString(),
    startedAt: row.startedAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

/**
 * Jobs advance by wall-clock time, so progress is always consistent even if the
 * server restarts or nobody is polling. Completion work runs lazily here.
 */
export async function tickJob(row: JobRow): Promise<JobView> {
  if (row.status !== "running") return toView(row);
  const steps = row.steps ?? [];
  const now = Date.now();
  let idx = row.stepIndex;
  let stepStart = row.stepStartedAt.getTime();
  while (idx < steps.length && now - stepStart >= steps[idx].ms) {
    stepStart += steps[idx].ms;
    idx++;
  }
  const total = steps.reduce((a, s) => a + s.ms, 0) || 1;
  const doneMs = steps.slice(0, idx).reduce((a, s) => a + s.ms, 0);
  const inStep = idx < steps.length ? Math.max(0, Math.min(now - stepStart, steps[idx].ms)) : 0;
  const progress = Math.max(0, Math.min(100, Math.floor(((doneMs + inStep) / total) * 100)));

  if (idx >= steps.length) {
    let result: Record<string, unknown> | null = null;
    let error: string | null = null;
    try {
      result = await completeJob(row);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    const [updated] = await db
      .update(jobs)
      .set({
        status: error ? "failed" : "completed",
        progress: error ? progress : 100,
        stage: error ? "Failed" : "Done",
        stepIndex: idx,
        result,
        error,
        completedAt: new Date(),
      })
      .where(eq(jobs.id, row.id))
      .returning();
    if (error && row.projectId) {
      await db.update(projects).set({ status: "failed", updatedAt: new Date() }).where(eq(projects.id, row.projectId));
    }
    return toView(updated);
  }
  if (idx !== row.stepIndex) {
    const [updated] = await db
      .update(jobs)
      .set({ stepIndex: idx, stepStartedAt: new Date(stepStart), progress, stage: steps[idx].label })
      .where(eq(jobs.id, row.id))
      .returning();
    return toView(updated);
  }
  return toView(row, { progress, stage: steps[idx]?.label ?? row.stage });
}

async function completeJob(row: JobRow): Promise<Record<string, unknown> | null> {
  const payload = (row.payload ?? {}) as Record<string, unknown>;
  if (!row.projectId && row.type !== "batch") return null;

  if (row.type === "analysis") {
    const [p] = await db.select().from(projects).where(eq(projects.id, row.projectId!));
    if (!p) throw new Error("Project not found");
    const templateId = (payload.template as string) || p.template || "vlog";
    const language = (payload.language as string) || p.language || "en";
    const duration = p.duration && p.duration > 5 ? p.duration : 60;
    const analysis = generateAnalysis({ seed: p.id, duration, template: templateId, language });
    const sentences = analysis.sentences.map((s) => ({ ...s }));
    const prompt = (payload.prompt as string) || p.prompt || "";
    const edl = templateEdl({
      analysis,
      sentences,
      templateId,
      aspect: ((payload.aspect as Aspect) || (p.aspect as Aspect)) as Aspect,
      prompt,
      version: 1,
    });
    await db.delete(edlVersions).where(eq(edlVersions.projectId, p.id));
    await db
      .update(projects)
      .set({ analysis, transcript: sentences, edl, status: "ready", template: templateId, language, historyIndex: 0, updatedAt: new Date() })
      .where(eq(projects.id, p.id));
    await db.insert(edlVersions).values({ projectId: p.id, label: `Auto edit · ${getTemplate(templateId).name}`, source: "automation", edl });
    return { stats: edl.stats, duration: edl.duration };
  }

  if (row.type === "render") {
    const [p] = await db.select().from(projects).where(eq(projects.id, row.projectId!));
    if (!p) throw new Error("Project not found");
    const preset = getPreset((payload.preset as string) || "youtube");
    const edl = (payload.edl as Edl) ?? p.edl;
    if (!edl) throw new Error("Nothing to render");
    const canRender = rendererAvailable();
    const fileName = `${slug(p.title)}-${preset.id}.${canRender ? "mp4" : "edl.json"}`;
    const [outW, outH] = outputSize(edl.aspect);
    const rate = (outW * outH) / 900;
    const [exp] = await db
      .insert(exportsTable)
      .values({
        projectId: p.id,
        preset: preset.id,
        resolution: `${outW} × ${outH}`,
        status: canRender ? "rendering" : "completed",
        fileName,
        sizeBytes: canRender ? 0 : Math.round(edl.duration * rate),
        durationSeconds: edl.duration,
        progress: canRender ? 0 : 100,
        completedAt: canRender ? undefined : new Date(),
      })
      .returning();
    if (!canRender) {
      // No video renderer on this server: fall back to the render package (the edit decision list).
      try {
        await fs.mkdir(path.join(process.cwd(), ".data", "exports"), { recursive: true });
        await fs.writeFile(path.join(process.cwd(), ".data", "exports", `${exp.id}.edl.json`), JSON.stringify({ project: p.title, preset, edl }, null, 2));
      } catch {
        /* non-fatal */
      }
    }
    await db.update(projects).set({ status: "ready", updatedAt: new Date() }).where(eq(projects.id, p.id));
    if (canRender) {
      // The video is rendered in the background; its progress is tracked on the export record.
      void renderExport(exp.id).catch(() => undefined);
    }
    return { exportId: exp.id, fileName, rendering: canRender, preset: preset.name };
  }

  if (row.type === "batch") {
    const ids = (payload.projectIds as string[]) ?? [];
    if (!ids.length) return { count: 0 };
    const list = await db.select().from(projects).where(inArray(projects.id, ids));
    const templateId = (payload.template as string) || "";
    const preset = getPreset((payload.preset as string) || "instagram-reel");
    const done: string[] = [];
    for (const p of list) {
      let analysis = p.analysis;
      let transcript = p.transcript;
      if (!analysis || !transcript) {
        analysis = generateAnalysis({ seed: p.id, duration: p.duration || 60, template: templateId || p.template, language: p.language });
        transcript = analysis.sentences.map((s) => ({ ...s }));
      }
      const tplId = templateId || p.template;
      const edl = templateEdl({
        analysis,
        sentences: transcript,
        templateId: tplId,
        aspect: preset.aspect,
        version: (p.edl?.version ?? 0) + 1,
      });
      edl.notes.push(`Batch: ${preset.name} preset applied`);
      await db
        .update(projects)
        .set({ analysis, transcript, template: tplId, aspect: preset.aspect, status: "ready", updatedAt: new Date() })
        .where(eq(projects.id, p.id));
      await saveEdlVersion(p.id, edl, `Batch · ${getTemplate(tplId).name} → ${preset.name}`, "batch");
      done.push(p.id);
    }
    return { count: done.length, projectIds: done };
  }

  if (row.type === "dub") {
    const [p] = await db.select().from(projects).where(eq(projects.id, row.projectId!));
    if (!p) throw new Error("Project not found");
    const language = (payload.language as string) || "en";
    const voiceCode = (payload.voice as string) || "aria";
    const voice = VOICES.find((v) => v.code === voiceCode)?.name ?? voiceCode;
    const name = languageName(language);
    const dubs = [...(p.dubs ?? []), { language, languageName: name, voice, status: "ready" as const }];
    if (p.edl) {
      const edl: Edl = { ...p.edl, notes: [...p.edl.notes, `AI voice-over: ${name} dub (${voice})`], version: p.edl.version + 1 };
      await saveEdlVersion(p.id, edl, `AI voice-over · ${name}`, "automation");
    } else {
      await db.update(projects).set({ dubs, updatedAt: new Date() }).where(eq(projects.id, p.id));
      return { dubs };
    }
    await db.update(projects).set({ dubs, status: "ready", updatedAt: new Date() }).where(eq(projects.id, p.id));
    return { dubs };
  }
  return null;
}

export async function tickJobById(id: string, userId: string): Promise<JobView | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const rows = await db.select().from(jobs).where(and(eq(jobs.id, id), eq(jobs.userId, userId))).limit(1);
  if (!rows[0]) return null;
  return tickJob(rows[0]);
}

export async function tickActiveJobs(userId: string): Promise<JobView[]> {
  const rows = await db.select().from(jobs).where(and(eq(jobs.userId, userId), eq(jobs.status, "running")));
  const out: JobView[] = [];
  for (const r of rows) out.push(await tickJob(r));
  return out;
}

export async function recentJobs(userId: string, limit = 12): Promise<JobView[]> {
  const rows = await db
    .select()
    .from(jobs)
    .where(eq(jobs.userId, userId))
    .orderBy(jobs.startedAt)
    .limit(200);
  const active = rows.filter((r) => r.status === "running");
  for (const a of active) await tickJob(a);
  const refreshed = await db.select().from(jobs).where(eq(jobs.userId, userId)).orderBy(jobs.startedAt).limit(200);
  return refreshed
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
    .slice(0, limit)
    .map((r) => toView(r));
}

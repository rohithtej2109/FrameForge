import { eq, count } from "drizzle-orm";
import { db } from "@/db";
import { users, projects, edlVersions, jobs, exportsTable, mediaAssets, type ProjectRow } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { generateAnalysis, templateEdl, applyPatch, parsePrompt } from "@/lib/pipeline";
import { ANALYSIS_STEPS, RENDER_STEPS, batchSteps, scaleSteps } from "@/lib/jobs";
import { getTemplate, getPreset } from "@/lib/library";
import type { Aspect, Edl } from "@/lib/types";
import { slug } from "@/lib/http";
import { renderExport, rendererAvailable } from "@/lib/render";

let seeding: Promise<void> | null = null;

/** Seeds the database on first boot so the app feels alive immediately. */
export function ensureSeed(): Promise<void> {
  if (!seeding) {
    seeding = runSeed().catch((e) => {
      console.error("[seed] failed:", e instanceof Error ? e.message : e);
      seeding = null;
    });
  }
  return seeding;
}

async function runSeed() {
  const [{ count: c }] = await db.select({ count: count() }).from(users);
  if (Number(c) > 0) return;

  const now = Date.now();
  const daysAgo = (d: number) => new Date(now - d * 86_400_000);

  const [demo] = await db
    .insert(users)
    .values([
      { email: "demo@montage.app", name: "Aarav Menon", passwordHash: hashPassword("demo123"), avatarColor: "#ff8a3d", plan: "Creator" },
      { email: "priya@framehouse.tv", name: "Priya Raman", passwordHash: hashPassword("studio123"), avatarColor: "#7fd1ff", plan: "Studio" },
    ])
    .returning();

  const SEED_VIDEOS = [
    { name: "Talking head at desk.mp4", file: "vlog-desk.mp4", duration: 8, size: 5_241_678 },
    { name: "Vertical creator shot.mp4", file: "shorts-vertical.mp4", duration: 10, size: 4_634_108 },
    { name: "Lifestyle to camera.mp4", file: "lifestyle.mp4", duration: 9, size: 5_866_014 },
    { name: "Classroom lecture.mp4", file: "lecture.mp4", duration: 11, size: 9_059_777 },
    { name: "Podcast interview.mp4", file: "podcast.mp4", duration: 12, size: 2_529_442 },
    { name: "Cafe owner presenting.mp4", file: "cafe.mp4", duration: 10, size: 4_620_509 },
  ];
  await db.insert(mediaAssets).values(
    SEED_VIDEOS.map((v) => ({
      userId: demo.id,
      name: v.name,
      type: "video",
      url: `/api/media/file/seed/${v.file}`,
      mime: "video/mp4",
      sizeBytes: v.size,
      duration: v.duration,
      tags: ["sample"],
    })),
  );

  interface Spec {
    title: string;
    description: string;
    template: string;
    aspect: Aspect;
    source: string;
    sourceName: string;
    poster: string;
    duration: number;
    size: number;
    language: string;
    tags: string[];
    days: number;
    state: "ready" | "draft" | "analyzing";
    starred?: boolean;
    mode: "simple" | "pro";
    prompt?: string;
    full?: boolean;
  }

  const specs: Spec[] = [
    {
      title: "My real morning routine (not the Instagram one)",
      description: "Honest vlog about batching content on Sundays. Filmed on a single mirrorless camera.",
      template: "vlog",
      aspect: "16:9",
      source: "/api/media/file/seed/lifestyle.mp4",
      sourceName: "morning-routine-master.mp4",
      poster: "/img/p-lifestyle.jpg",
      duration: 96,
      size: 184_300_000,
      language: "en",
      tags: ["vlog", "lifestyle"],
      days: 0.3,
      state: "ready",
      starred: true,
      mode: "pro",
      prompt: "make it fast-paced with bold captions and lo-fi music",
      full: true,
    },
    {
      title: "Premiere is too complex. Here's my 3-step workflow",
      description: "Tutorial for creators switching from desktop editors.",
      template: "tutorial",
      aspect: "16:9",
      source: "/api/media/file/seed/vlog-desk.mp4",
      sourceName: "premiere-alternative-tutorial.mp4",
      poster: "/img/p-vlog.jpg",
      duration: 142,
      size: 261_000_000,
      language: "en",
      tags: ["tutorial", "workflow"],
      days: 1.2,
      state: "ready",
      mode: "simple",
    },
    {
      title: "Photosynthesis in 12 minutes · Grade 10 Biology",
      description: "Lecture recording for the class channel. Needs chapters and captions for revision.",
      template: "lecture",
      aspect: "16:9",
      source: "/api/media/file/seed/lecture.mp4",
      sourceName: "bio-lecture-week-4.mp4",
      poster: "/img/p-lecture.jpg",
      duration: 552,
      size: 1_920_000_000,
      language: "en",
      tags: ["lecture", "school"],
      days: 2.4,
      state: "ready",
      mode: "simple",
    },
    {
      title: "The Creator Economy Podcast · Ep. 42",
      description: "Two-mic studio recording with Priya from Framehouse.",
      template: "podcast",
      aspect: "16:9",
      source: "/api/media/file/seed/podcast.mp4",
      sourceName: "podcast-ep42-master.mp4",
      poster: "/img/p-podcast.jpg",
      duration: 1260,
      size: 4_100_000_000,
      language: "en",
      tags: ["podcast", "interview"],
      days: 3.5,
      state: "ready",
      mode: "pro",
    },
    {
      title: "சாம்பார் 1 நிமிடத்தில் | Sambar in 60 seconds",
      description: "Tamil cooking reel with karaoke-style captions.",
      template: "vlog",
      aspect: "9:16",
      source: "/api/media/file/seed/cafe.mp4",
      sourceName: "sambar-reel-ta.mp4",
      poster: "/img/p-cafe.jpg",
      duration: 61,
      size: 88_000_000,
      language: "ta",
      tags: ["cooking", "tamil", "reel"],
      days: 4.2,
      state: "ready",
      starred: true,
      mode: "simple",
    },
    {
      title: "Best phone under ₹20,000 · honest review",
      description: "Hindi tech review. Analysis is running right now.",
      template: "tutorial",
      aspect: "9:16",
      source: "/api/media/file/seed/shorts-vertical.mp4",
      sourceName: "phone-review-hi.mp4",
      poster: "/img/p-vertical.jpg",
      duration: 73,
      size: 142_000_000,
      language: "hi",
      tags: ["tech", "hindi", "review"],
      days: 0,
      state: "analyzing",
      mode: "simple",
    },
    {
      title: "Autumn Blend launch · Roast & Co",
      description: "Product announcement for the cafe's Instagram feed.",
      template: "business",
      aspect: "4:5",
      source: "/api/media/file/seed/cafe.mp4",
      sourceName: "autumn-blend-announcement.mp4",
      poster: "/img/b-ingredients.jpg",
      duration: 74,
      size: 151_000_000,
      language: "en",
      tags: ["business", "product"],
      days: 0.7,
      state: "draft",
      mode: "simple",
    },
    {
      title: "3 lighting tips that make Reels look expensive",
      description: "Short, punchy tips video for Shorts and Reels.",
      template: "vlog",
      aspect: "9:16",
      source: "/api/media/file/seed/shorts-vertical.mp4",
      sourceName: "lighting-tips.mp4",
      poster: "/img/p-vertical.jpg",
      duration: 48,
      size: 64_000_000,
      language: "en",
      tags: ["shorts", "tips"],
      days: 5.5,
      state: "ready",
      mode: "simple",
    },
  ];

  async function insertProject(userId: string, spec: Spec): Promise<ProjectRow> {
    const at = daysAgo(spec.days);
    const [row] = await db
      .insert(projects)
      .values({
        userId,
        title: spec.title,
        description: spec.description,
        aspect: spec.aspect,
        mode: spec.mode,
        template: spec.template,
        prompt: spec.prompt ?? "",
        status: spec.state === "ready" ? "draft" : spec.state,
        sourceUrl: spec.source,
        sourceName: spec.sourceName,
        poster: spec.poster,
        duration: spec.duration,
        sizeBytes: spec.size,
        language: spec.language,
        tags: spec.tags,
        isStarred: !!spec.starred,
        createdAt: at,
        updatedAt: at,
      })
      .returning();
    return row;
  }

  async function makeReady(userId: string, p: ProjectRow, spec: Spec) {
    const base = daysAgo(spec.days);
    const analysis = generateAnalysis({ seed: p.id, duration: spec.duration, template: spec.template, language: spec.language });
    const sentences = analysis.sentences.map((s) => ({ ...s }));
    const v0 = templateEdl({ analysis, sentences, templateId: spec.template, aspect: spec.aspect, version: 1 });
    const versions: { label: string; source: string; edl: Edl; createdAt: Date }[] = [
      { label: `Auto edit · ${getTemplate(spec.template).name} style`, source: "automation", edl: v0, createdAt: new Date(base.getTime() + 9_000) },
    ];
    let current = v0;
    if (spec.prompt) {
      const patched = applyPatch({ edl: v0, analysis, sentences, patch: parsePrompt(spec.prompt) });
      versions.push({ label: `Prompt · "${spec.prompt}"`, source: "prompt", edl: patched, createdAt: new Date(base.getTime() + 240_000) });
      current = patched;
    }
    if (spec.full && current.clips.length > 1) {
      const clips = current.clips.map((c, i) => (i === current.clips.length - 1 ? { ...c, end: Math.round((c.end - 0.7) * 1000) / 1000 } : c));
      const trimmed: Edl = { ...current, clips, duration: Math.round(clips.reduce((a, c) => a + c.end - c.start, 0) * 100) / 100, version: current.version + 1 };
      versions.push({ label: "Manual trim · tightened the outro", source: "manual", edl: trimmed, createdAt: new Date(base.getTime() + 300_000) });
      current = trimmed;
      const withMusic: Edl = { ...trimmed, music: { id: "m_rain", title: "Rain on Glass", mood: "lo-fi", bpm: 76, volume: 0.35, duck: true }, version: trimmed.version + 1 };
      versions.push({ label: "Music · Rain on Glass", source: "manual", edl: withMusic, createdAt: new Date(base.getTime() + 360_000) });
      current = withMusic;
    }
    await db
      .update(projects)
      .set({ analysis, transcript: sentences, edl: current, status: "ready", historyIndex: versions.length - 1 })
      .where(eq(projects.id, p.id));
    await db.insert(edlVersions).values(versions.map((v) => ({ projectId: p.id, label: v.label, source: v.source, edl: v.edl, createdAt: v.createdAt })));
    await db.insert(jobs).values({
      userId,
      projectId: p.id,
      type: "analysis",
      status: "completed",
      progress: 100,
      stage: "Done",
      steps: ANALYSIS_STEPS,
      stepIndex: ANALYSIS_STEPS.length,
      stepStartedAt: base,
      startedAt: base,
      completedAt: new Date(base.getTime() + 9_000),
      result: { stats: v0.stats, duration: v0.duration },
    });
    return current;
  }

  async function makeExport(userId: string, p: ProjectRow, presetId: string, at: Date, real = false) {
    const preset = getPreset(presetId);
    const edl = p.edl as Edl | null;
    if (!edl) return;
    const base = `${slug(p.title)}-${preset.id}`;
    await db.insert(jobs).values({
      userId,
      projectId: p.id,
      type: "render",
      status: "completed",
      progress: 100,
      stage: "Done",
      steps: RENDER_STEPS,
      stepIndex: RENDER_STEPS.length,
      stepStartedAt: at,
      startedAt: at,
      completedAt: new Date(at.getTime() + 7_500),
      payload: { preset: presetId },
      result: { fileName: `${base}.${real ? "mp4" : "edl.json"}` },
    });
    const [exp] = await db
      .insert(exportsTable)
      .values(
        real && rendererAvailable()
          ? { projectId: p.id, preset: presetId, resolution: preset.resolution, status: "rendering", fileName: `${base}.mp4`, sizeBytes: 0, durationSeconds: edl.duration, progress: 0, createdAt: at }
          : { projectId: p.id, preset: presetId, resolution: preset.resolution, status: "completed", fileName: `${base}.edl.json`, sizeBytes: JSON.stringify(edl).length, durationSeconds: edl.duration, progress: 100, createdAt: at, completedAt: new Date(at.getTime() + 7_500) },
      )
      .returning();
    if (real && rendererAvailable()) realExports.push(exp.id);
  }
  const realExports: string[] = [];

  const created: Record<string, ProjectRow> = {};
  for (const spec of specs) {
    const p = await insertProject(demo.id, spec);
    created[spec.title] = p;
    if (spec.state === "ready") {
      p.edl = await makeReady(demo.id, p, spec);
    }
  }

  // live analysis job for the Hindi project so progress is visible on first load
  const hindi = created["Best phone under ₹20,000 · honest review"];
  if (hindi) {
    await db.insert(jobs).values({
      userId: demo.id,
      projectId: hindi.id,
      type: "analysis",
      status: "running",
      progress: 0,
      stage: ANALYSIS_STEPS[0].label,
      steps: scaleSteps(ANALYSIS_STEPS, 3),
      stepIndex: 0,
      stepStartedAt: new Date(),
      startedAt: new Date(),
      payload: { template: "tutorial", language: "hi" },
    });
  }

  const vlog = created["My real morning routine (not the Instagram one)"];
  const tutorial = created["Premiere is too complex. Here's my 3-step workflow"];
  const sambar = created["சாம்பார் 1 நிமிடத்தில் | Sambar in 60 seconds"];
  const lighting = created["3 lighting tips that make Reels look expensive"];
  if (vlog) await makeExport(demo.id, vlog, "youtube", daysAgo(0.1), true);
  if (tutorial) await makeExport(demo.id, tutorial, "tiktok", daysAgo(0.9));
  if (sambar) await makeExport(demo.id, sambar, "instagram-reel", daysAgo(3.8), true);
  if (lighting) await makeExport(demo.id, lighting, "youtube-shorts", daysAgo(5.1));

  if (sambar && lighting) {
    const ids = [sambar.id, lighting.id];
    await db.insert(jobs).values({
      userId: demo.id,
      projectId: null,
      type: "batch",
      status: "completed",
      progress: 100,
      stage: "Done",
      steps: batchSteps(ids.length),
      stepIndex: batchSteps(ids.length).length,
      stepStartedAt: daysAgo(4.9),
      startedAt: daysAgo(4.9),
      completedAt: new Date(daysAgo(4.9).getTime() + 5_000),
      payload: { projectIds: ids, preset: "instagram-reel", template: "vlog" },
      result: { count: ids.length, projectIds: ids },
    });
  }

  // second user with one isolated project
  const [client] = await db
    .insert(projects)
    .values({
      userId: demo.id === demo.id ? (await db.select({ id: users.id }).from(users).where(eq(users.email, "priya@framehouse.tv")))[0].id : demo.id,
      title: "Client promo · Blossom Yoga studio",
      description: "15-second promo cut from the launch shoot.",
      aspect: "1:1",
      mode: "simple",
      template: "business",
      status: "draft",
      sourceUrl: "/api/media/file/seed/cafe.mp4",
      sourceName: "blossom-yoga-promo.mp4",
      poster: "/img/p-cafe.jpg",
      duration: 40,
      sizeBytes: 51_000_000,
      language: "en",
      tags: ["client"],
      createdAt: daysAgo(1.8),
      updatedAt: daysAgo(1.8),
    })
    .returning();
  await makeReady((await db.select({ id: users.id }).from(users).where(eq(users.email, "priya@framehouse.tv")))[0].id, client, {
    ...(specs[6] as Spec),
    duration: 40,
    aspect: "1:1",
    template: "business",
  });

  // Render the two sample videos in the background once the seed data is in place.
  for (const id of realExports) void renderExport(id).catch(() => undefined);
  console.log("[seed] demo data created · demo@montage.app / demo123");
}

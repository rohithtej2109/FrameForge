import type { ExportRow, ProjectRow, EdlVersionRow } from "@/db/schema";
import { versionSummary } from "./edl-store";
import type { JobView } from "./types";

export function projectSummary(p: ProjectRow, job: JobView | null) {
  return {
    id: p.id,
    title: p.title,
    aspect: p.aspect,
    mode: p.mode,
    template: p.template,
    prompt: p.prompt,
    status: p.status,
    poster: p.poster,
    sourceUrl: p.sourceUrl,
    sourceName: p.sourceName,
    duration: p.duration,
    sizeBytes: p.sizeBytes,
    language: p.language,
    isStarred: p.isStarred,
    tags: p.tags ?? [],
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    editDuration: p.edl?.duration ?? 0,
    clips: p.edl?.clips.length ?? 0,
    stats: p.edl?.stats ?? null,
    job: job && job.status === "running" ? { id: job.id, type: job.type, progress: job.progress, stage: job.stage } : null,
  };
}

export function exportSummary(e: ExportRow) {
  return {
    id: e.id,
    preset: e.preset,
    format: e.format,
    resolution: e.resolution,
    status: e.status,
    progress: e.progress ?? 0,
    error: e.error ?? null,
    fileName: e.fileName,
    sizeBytes: e.sizeBytes,
    hasVideo: e.status === "completed" && e.fileName.endsWith(".mp4") && e.progress === 100,
    url: e.fileName.endsWith(".mp4") ? `/api/exports/${e.id}/file` : null,
    durationSeconds: e.durationSeconds,
    createdAt: e.createdAt.toISOString(),
    completedAt: e.completedAt ? e.completedAt.toISOString() : null,
  };
}

export function projectDetail(p: ProjectRow, versions: EdlVersionRow[], exps: ExportRow[], job: JobView | null) {
  return {
    ...projectSummary(p, job),
    job,
    description: p.description,
    transcript: p.transcript ?? [],
    analysis: p.analysis
      ? {
          language: p.analysis.language,
          languageName: p.analysis.languageName,
          silences: p.analysis.silences,
          scenes: p.analysis.scenes,
          highlights: p.analysis.highlights,
          faces: p.analysis.faces,
          bpm: p.analysis.bpm,
          speakers: p.analysis.speakers,
          mood: p.analysis.mood,
          wordCount: p.analysis.wordCount,
          duration: p.analysis.duration,
        }
      : null,
    edl: p.edl,
    dubs: p.dubs ?? [],
    historyIndex: p.historyIndex,
    versions: versions.map(versionSummary),
    exports: exps.map(exportSummary),
  };
}

export type ProjectDetail = ReturnType<typeof projectDetail>;
export type ProjectSummary = ReturnType<typeof projectSummary>;

export type ExportSummary = ReturnType<typeof exportSummary>;

import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  doublePrecision,
  bigint,
  index,
} from "drizzle-orm/pg-core";
import type { Analysis, Sentence, Edl, JobStep, UserPrefs, DubTrack } from "@/lib/types";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  avatarColor: text("avatar_color").default("#ff8a3d").notNull(),
  plan: text("plan").default("Creator").notNull(),
  preferences: jsonb("preferences").$type<UserPrefs>().default({}).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").default("").notNull(),
    aspect: text("aspect").default("16:9").notNull(),
    mode: text("mode").default("simple").notNull(),
    template: text("template").default("vlog").notNull(),
    prompt: text("prompt").default("").notNull(),
    status: text("status").default("draft").notNull(), // draft | analyzing | ready | rendering | failed
    sourceUrl: text("source_url").default("").notNull(),
    sourceName: text("source_name").default("").notNull(),
    poster: text("poster").default("").notNull(),
    duration: doublePrecision("duration").default(0).notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).default(0).notNull(),
    language: text("language").default("en").notNull(),
    analysis: jsonb("analysis").$type<Analysis | null>(),
    transcript: jsonb("transcript").$type<Sentence[]>(),
    edl: jsonb("edl").$type<Edl | null>(),
    dubs: jsonb("dubs").$type<DubTrack[]>().default([]).notNull(),
    historyIndex: integer("history_index").default(-1).notNull(),
    tags: jsonb("tags").$type<string[]>().default([]).notNull(),
    isStarred: boolean("is_starred").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("projects_user_idx").on(t.userId, t.updatedAt)],
);

export const edlVersions = pgTable("edl_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  source: text("source").notNull(), // automation | manual | prompt | transcript | template | restore | batch
  edl: jsonb("edl").$type<Edl>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    type: text("type").notNull(), // analysis | render | batch | dub
    status: text("status").default("running").notNull(), // running | completed | failed
    progress: integer("progress").default(0).notNull(),
    stage: text("stage").default("").notNull(),
    steps: jsonb("steps").$type<JobStep[]>().notNull(),
    stepIndex: integer("step_index").default(0).notNull(),
    stepStartedAt: timestamp("step_started_at").notNull(),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
    payload: jsonb("payload").$type<Record<string, unknown>>().default({}).notNull(),
    result: jsonb("result").$type<Record<string, unknown> | null>(),
    error: text("error"),
  },
  (t) => [index("jobs_user_idx").on(t.userId, t.startedAt)],
);

export const exportsTable = pgTable("exports", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  preset: text("preset").notNull(),
  format: text("format").default("MP4 · H.264").notNull(),
  resolution: text("resolution").notNull(),
  status: text("status").default("queued").notNull(), // queued | rendering | completed | failed
  fileName: text("file_name").default("").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).default(0).notNull(),
  durationSeconds: doublePrecision("duration_seconds").default(0).notNull(),
  progress: integer("progress").default(0).notNull(),
  error: text("error"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
});

export const mediaAssets = pgTable("media_assets", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  type: text("type").default("video").notNull(), // video | image | audio
  url: text("url").notNull(),
  mime: text("mime").default("").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).default(0).notNull(),
  duration: doublePrecision("duration").default(0).notNull(),
  tags: jsonb("tags").$type<string[]>().default([]).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type UserRow = typeof users.$inferSelect;
export type ProjectRow = typeof projects.$inferSelect;
export type JobRow = typeof jobs.$inferSelect;
export type ExportRow = typeof exportsTable.$inferSelect;
export type MediaAssetRow = typeof mediaAssets.$inferSelect;
export type EdlVersionRow = typeof edlVersions.$inferSelect;

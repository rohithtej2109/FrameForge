# FrameForge

Full-stack automated video editor (UI brand: **Montage**) built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **PostgreSQL**, and **Drizzle ORM**.

Upload a video, pick a style template or type an edit prompt, and manage auto-cuts, captions, highlights, B-roll, dubs, timeline edits, batch processing, and multi-platform exports from a single workspace.

---

## Tech Stack

- **Framework**: Next.js `16.4.6` (App Router) & React `19.2.6`
- **Language**: TypeScript `5.9`
- **Styling**: Tailwind CSS `4.1`, `lucide-react`, Manrope Variable & JetBrains Mono fonts
- **Database**: PostgreSQL (`pg`) + Drizzle ORM (`drizzle-orm` / `drizzle-kit`)
- **Auth**: `scrypt` salted password hashing (`crypto.timingSafeEqual`), DB-backed sessions with HTTP-only cookie (`montage_session`) and Bearer / `x-montage-session` header fallback
- **Rendering**: Local `ffmpeg` pipeline (`src/lib/render.ts`) for MP4 (H.264) export

---

## Features

- **Project Workspace & Dashboard** (`/dashboard`, `/projects/new`): Create, search, tag, star, and monitor video editing projects with persistent job progress.
- **Interactive Video Editor** (`/projects/[id]`): Custom player, multi-track timeline, editing panels, prompt-based edits, transcript editing, undo/redo EDL version history, color looks, caption styling, and export dialogs.
- **Automated Analysis Pipeline** (`src/lib/pipeline.ts`): Deterministic analysis workflow covering scene detection, filler/retake removal, pacing controls, highlights, reels, zooms, transitions, and music selection.
  > *Note*: The analysis models in `src/lib/pipeline.ts` are currently simulated/deterministic so the entire workflow runs locally without external AI API keys.
- **Batch Processing** (`/batch`): Queue automated edits across multiple projects.
- **Media Library** (`/library`): Upload and manage source videos, audio, and images (`.data/uploads/`, up to `250 MB` per file).
- **Multi-Aspect Exports**: Supports `16:9` (`1280×720`), `9:16` (`720×1280`), `1:1` (`960×960`), and `4:5` (`864×1080`) MP4 H.264 renders via `ffmpeg`.
- **Theme Support**: Dark and light mode persisted via `montage_theme` cookie / `localStorage`.

---

## Repository Structure

```text
FrameForge/
├── drizzle/                    # SQL migrations & Drizzle metadata
├── scripts/
│   └── generate-music.cjs      # Procedural background music asset generator
├── src/
│   ├── app/
│   │   ├── (app)/              # Authenticated app pages (dashboard, batch, library, projects, settings)
│   │   ├── api/                # REST API routes (auth, projects, media, exports, jobs, batch, health)
│   │   ├── login/ & signup/    # Authentication pages
│   │   ├── layout.tsx          # Root layout & theme bootstrap
│   │   └── globals.css         # Tailwind v4 & design tokens
│   ├── components/
│   │   ├── editor/             # Editor workspace (player, timeline, panels, dialogs)
│   │   └── *.tsx               # Shell, dashboard, library, batch, settings, auth & UI primitives
│   ├── db/
│   │   ├── index.ts            # PostgreSQL pool & Drizzle client
│   │   ├── schema.ts           # Relational schema (users, sessions, projects, edl_versions, jobs, exports, media_assets)
│   │   └── seed.ts             # Database seed script
│   ├── lib/                    # Auth, EDL store, jobs, library, pipeline, render, types & HTTP helpers
│   └── middleware.ts           # Route middleware
├── drizzle.config.json
├── eslint.config.mjs
├── next.config.ts
├── postcss.config.mjs
├── tsconfig.json
├── package.json
└── .env.example
```

---

## Getting Started

### Prerequisites

- **Node.js** 20+ and `npm`
- **PostgreSQL** database running locally or remotely
- *(Optional, for MP4 rendering)* **FFmpeg** binary placed at `bin/ffmpeg` (executable)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and set your PostgreSQL connection string:

```bash
cp .env.example .env
```

```env
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db
```

### 3. Run database migrations

```bash
npx drizzle-kit migrate
```

### 4. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript type check (`tsc --noEmit`) |

---

## API Overview

| Group | Endpoints |
| :--- | :--- |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/auth/probe` |
| **Projects** | `GET/POST /api/projects`, `GET/PATCH/DELETE /api/projects/[id]` |
| **Editing** | `POST /api/projects/[id]/analyze`, `/prompt`, `/transcript`, `/edl`, `/dub`, `/export`, `GET/POST /api/projects/[id]/history` |
| **Jobs & Batch** | `GET /api/jobs`, `POST /api/batch`, `GET /api/dashboard` |
| **Media & Exports** | `POST /api/media/upload`, `GET /api/media/file/[...name]`, `DELETE /api/media/[id]`, `GET /api/library`, `GET /api/exports/[id]`, `GET /api/exports/[id]/file` |
| **Health** | `GET /api/health` |

---

## Notes on Local Assets

- Runtime uploads and rendered exports are stored under `.data/uploads/` and `.data/exports/` (gitignored).
- To enable actual MP4 rendering via `src/lib/render.ts`, place an executable `ffmpeg` binary at `bin/ffmpeg`.
- Background music assets can be generated into `public/music/` using `scripts/generate-music.cjs`.

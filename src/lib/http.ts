import { NextResponse } from "next/server";
import { getSessionUser, getUserByToken } from "./auth";
import type { PublicUser } from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function err(message: string, status = 400) {
  return NextResponse.json({ message }, { status });
}

export async function guard(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    console.error("[api]", e);
    return err("Something went wrong on our side. Please try again.", 500);
  }
}

export async function requireUser(req?: Request): Promise<PublicUser> {
  const user = await getSessionUser();
  if (user) return user;
  // <video> / <img> requests cannot carry an Authorization header, so media URLs
  // may pass the session token as a query parameter instead.
  const t = req ? (new URL(req.url).searchParams.get("mt") ?? new URL(req.url).searchParams.get("t")) : null;
  const viaParam = t ? await getUserByToken(t) : null;
  if (viaParam) return viaParam;
  throw new ApiError(401, "Please sign in to continue.");
}

export async function readBody<T extends Record<string, unknown>>(req: Request): Promise<Partial<T>> {
  try {
    return (await req.json()) as Partial<T>;
  } catch {
    return {};
  }
}

export function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48)
      .replace(/^-+|-+$/g, "") || "untitled"
  );
}

import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { cookies, headers } from "next/headers";
import { eq, and, gt } from "drizzle-orm";
import { db } from "@/db";
import { users, sessions, type UserRow } from "@/db/schema";
import type { PublicUser, UserPrefs } from "./types";

export const SESSION_COOKIE = "montage_session";
export const SESSION_DAYS = 30;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarColor: row.avatarColor,
    plan: row.plan,
    preferences: (row.preferences ?? {}) as UserPrefs,
  };
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
  await db.insert(sessions).values({ userId, token, expiresAt: expires });
  return token;
}

/**
 * True when the browser reached us over https. Proxies do not always forward the
 * protocol header, so fall back to the Origin the browser sent with the request
 * and finally to "anything that is not a loopback host is a public https preview".
 */
export function isSecureRequest(req?: Request): boolean {
  const forwarded = req?.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwarded) return forwarded === "https";
  const origin = req?.headers.get("origin");
  if (origin) return origin.toLowerCase().startsWith("https:");
  const host = (req?.headers.get("x-forwarded-host") ?? req?.headers.get("host") ?? "").split(":")[0].trim().toLowerCase();
  const local = host === "" || host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "[::1]" || host === "::1";
  if (!local) return true;
  return !!req?.url?.toLowerCase().startsWith("https:");
}

/**
 * Cookie flags that work on plain http previews (no `Secure`) and on https,
 * including https previews embedded in a frame (`SameSite=None` needs `Secure`).
 * Cookies are a convenience only: the app also authenticates with the bearer
 * token returned by /api/auth/login, so sign-in works when cookies are blocked.
 */
export async function setSessionCookie(token: string, req?: Request) {
  const store = await cookies();
  const secure = isSecureRequest(req);
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: secure ? "none" : "lax",
    secure,
    path: "/",
    maxAge: SESSION_DAYS * 24 * 3600,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function getUserByToken(token: string | null | undefined): Promise<PublicUser | null> {
  if (!token) return null;
  const rows = await db
    .select({ user: users, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.token, token), gt(sessions.expiresAt, new Date())))
    .limit(1);
  if (!rows.length) return null;
  return toPublicUser(rows[0].user);
}

/** Session token sent by the client in the standard or the backup header. */
export async function bearerToken(): Promise<string | null> {
  try {
    const h = await headers();
    const auth = h.get("authorization");
    if (auth && /^bearer\s+/i.test(auth)) return auth.replace(/^bearer\s+/i, "").trim();
    return h.get("x-montage-session")?.trim() || null;
  } catch {
    return null;
  }
}

/** Resolves the current user from the session cookie or the bearer token. */
export async function getSessionUser(): Promise<PublicUser | null> {
  const store = await cookies();
  return getUserByToken(store.get(SESSION_COOKIE)?.value ?? (await bearerToken()));
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

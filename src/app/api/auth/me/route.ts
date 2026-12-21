import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { json, err, readBody, guard } from "@/lib/http";
import { clearSessionCookie, getSessionUser, hashPassword, verifyPassword, SESSION_COOKIE, toPublicUser } from "@/lib/auth";
import { db } from "@/db";
import { users, sessions } from "@/db/schema";
import type { UserPrefs } from "@/lib/types";

export async function POST() {
  return guard(async () => {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (token) await db.delete(sessions).where(eq(sessions.token, token));
    await clearSessionCookie();
    return json({ ok: true });
  });
}

export async function GET() {
  return guard(async () => {
    const user = await getSessionUser();
    return json({ user });
  });
}

export async function PATCH(req: Request) {
  return guard(async () => {
    const user = await getSessionUser();
    if (!user) return err("Please sign in to continue.", 401);
    const b = await readBody<{ name?: string; preferences?: UserPrefs; currentPassword?: string; newPassword?: string }>(req);
    if (b.name !== undefined) {
      const name = b.name.trim();
      if (name.length < 2) return err("Name is too short.");
      await db.update(users).set({ name }).where(eq(users.id, user.id));
    }
    if (b.preferences !== undefined) {
      await db.update(users).set({ preferences: b.preferences }).where(eq(users.id, user.id));
    }
    if (b.newPassword) {
      const rows = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      const u = rows[0];
      if (!u || !verifyPassword(b.currentPassword ?? "", u.passwordHash)) return err("Current password is incorrect.", 403);
      if (b.newPassword.length < 6) return err("New password must be at least 6 characters.");
      await db.update(users).set({ passwordHash: hashPassword(b.newPassword) }).where(eq(users.id, user.id));
    }
    const rows = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
    return json({ user: rows[0] ? toPublicUser(rows[0]) : user });
  });
}

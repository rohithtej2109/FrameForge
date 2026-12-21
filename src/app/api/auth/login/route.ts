import { eq } from "drizzle-orm";
import { json, err, readBody, guard } from "@/lib/http";
import { validateEmail, verifyPassword, createSession, setSessionCookie, toPublicUser } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ensureSeed } from "@/db/seed";

export async function POST(req: Request) {
  return guard(async () => {
    await ensureSeed();
    const b = await readBody<{ email: string; password: string }>(req);
    const email = (b.email ?? "").trim().toLowerCase();
    const password = b.password ?? "";
    if (!validateEmail(email)) return err("Enter a valid email address.");
    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const u = rows[0];
    if (!u || !verifyPassword(password, u.passwordHash)) return err("Incorrect email or password.", 401);
    const token = await createSession(u.id);
    await setSessionCookie(token, req);
    return json({ user: toPublicUser(u), token });
  });
}

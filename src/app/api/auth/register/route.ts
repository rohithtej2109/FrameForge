import { eq } from "drizzle-orm";
import { json, err, readBody, guard } from "@/lib/http";
import { validateEmail, hashPassword, createSession, setSessionCookie, toPublicUser } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ensureSeed } from "@/db/seed";

export async function POST(req: Request) {
  return guard(async () => {
    await ensureSeed();
    const b = await readBody<{ name: string; email: string; password: string }>(req);
    const name = (b.name ?? "").trim();
    const email = (b.email ?? "").trim().toLowerCase();
    const password = b.password ?? "";
    if (name.length < 2) return err("Please enter your name.");
    if (!validateEmail(email)) return err("Enter a valid email address.");
    if (password.length < 6) return err("Password must be at least 6 characters.");
    const exists = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (exists.length) return err("An account with this email already exists. Try signing in.", 409);
    const [u] = await db.insert(users).values({ name, email, passwordHash: hashPassword(password) }).returning();
    const token = await createSession(u.id);
    await setSessionCookie(token, req);
    return json({ user: toPublicUser(u), token }, 201);
  });
}

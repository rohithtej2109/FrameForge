import type { ReactNode } from "react";
import { getSessionUser } from "@/lib/auth";
import { ensureSeed } from "@/db/seed";
import { Shell } from "@/components/shell";
import { AuthGuard } from "@/components/loaders";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  await ensureSeed();
  // With cookies the user is known right here. Without them (blocked in an embedded
  // preview) AuthGuard verifies the stored session token on the client.
  let user = null;
  try {
    user = await getSessionUser();
  } catch {
    user = null; // AuthGuard verifies the session token on the client instead
  }
  return (
    <AuthGuard authenticated={!!user}>
      <Shell user={user}>{children}</Shell>
    </AuthGuard>
  );
}

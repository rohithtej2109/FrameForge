import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { ensureSeed } from "@/db/seed";
import { AuthScreen } from "@/components/auth-screen";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reason?: string }> }) {
  await ensureSeed();
  let signedIn = false;
  try {
    signedIn = !!(await getSessionUser());
  } catch {
    signedIn = false; // never block the sign-in page because of a database hiccup
  }
  if (signedIn) redirect("/dashboard");
  const { next, reason } = await searchParams;
  return <AuthScreen mode="login" next={next} reason={reason} />;
}

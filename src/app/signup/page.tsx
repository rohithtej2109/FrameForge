import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { ensureSeed } from "@/db/seed";
import { AuthScreen } from "@/components/auth-screen";

export default async function SignupPage() {
  await ensureSeed();
  let signedIn = false;
  try {
    signedIn = !!(await getSessionUser());
  } catch {
    signedIn = false; // never block the sign-in page because of a database hiccup
  }
  if (signedIn) redirect("/dashboard");
  return <AuthScreen mode="signup" />;
}

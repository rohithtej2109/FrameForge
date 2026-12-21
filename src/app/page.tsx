import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { ensureSeed } from "@/db/seed";

export const dynamic = "force-dynamic";

export default async function Home() {
  await ensureSeed();
  let signedIn = false;
  try {
    signedIn = !!(await getSessionUser());
  } catch {
    signedIn = false;
  }
  redirect(signedIn ? "/dashboard" : "/login");
}

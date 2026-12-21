import { cookies } from "next/headers";
import { json, guard } from "@/lib/http";
import { isSecureRequest } from "@/lib/auth";

/**
 * Reports which sign-in channels work between this browser and the server:
 * cookies, the standard header, the backup header and the URL parameter.
 * Sets a short-lived probe cookie so a second call can tell whether cookies survive.
 */
export async function GET(req: Request) {
  return guard(async () => {
    const h = req.headers;
    const store = await cookies();
    const secure = isSecureRequest(req);
    const res = json({
      ok: true,
      cookie: store.get("montage_probe")?.value === "1",
      authorization: /^bearer\s+probe$/i.test(h.get("authorization") ?? ""),
      custom: h.get("x-montage-session") === "probe",
      query: new URL(req.url).searchParams.get("mt") === "probe",
    });
    res.cookies.set({
      name: "montage_probe",
      value: "1",
      path: "/",
      httpOnly: true,
      sameSite: secure ? "none" : "lax",
      secure,
      maxAge: 120,
    });
    return res;
  });
}

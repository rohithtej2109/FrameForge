export const TOKEN_KEY = "montage_token";
/** Backup header for the session token (some previews remove the standard Authorization header). */
export const SESSION_HEADER = "x-montage-session";

/* ---------------------------------------------------------------------------
 * Session token. Sign-in must not depend on any single browser feature, because
 * embedded previews often block cookies, block local storage, or strip headers.
 * The token is therefore kept in memory (always) and in local storage (when
 * allowed), and sent to the server by three independent channels at once:
 *   1. the standard Authorization header
 *   2. a plain custom header
 *   3. a URL parameter (relayed to a header by the app's middleware)
 * ------------------------------------------------------------------------- */

let memoryToken: string | null = null;

export function getToken(): string | null {
  if (memoryToken) return memoryToken;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  memoryToken = token;
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable: the in-memory token still works for this visit */
  }
}

export function storageAvailable(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const k = "montage_probe";
    window.localStorage.setItem(k, "1");
    window.localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}`, [SESSION_HEADER]: token } : {};
}

/** Adds the session token to a same-origin URL as a parameter (<video>/<img> cannot send headers). */
export function withToken(url: string): string {
  const token = getToken();
  if (!token || !url.startsWith("/api/") || /[?&]mt=/.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}mt=${encodeURIComponent(token)}`;
}

function onUnauthorized() {
  setToken(null);
  if (typeof window === "undefined") return;
  const { pathname, search } = window.location;
  if (pathname.startsWith("/login") || pathname.startsWith("/signup")) return;
  window.location.assign(`/login?reason=session&next=${encodeURIComponent(pathname + search)}`);
}

export async function api<T = unknown>(
  path: string,
  init: { method?: string; json?: unknown; body?: BodyInit; headers?: Record<string, string>; signal?: AbortSignal } = {},
): Promise<T> {
  const method = init.method ?? (init.json !== undefined ? "POST" : "GET");
  const controller = typeof AbortController !== "undefined" && !init.signal ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), init.body ? 180000 : 30000) : null;
  let res: Response;
  try {
    res = await fetch(withToken(path), {
      method,
      headers: { ...(init.json !== undefined ? { "Content-Type": "application/json" } : {}), ...(init.headers ?? {}), ...authHeaders() },
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
      signal: init.signal ?? (controller?.signal as AbortSignal | undefined),
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError" && !init.signal) throw new Error("The server took too long to respond. Please try again.");
    throw new Error("Could not reach the Montage server. Check your connection and try again.");
  } finally {
    if (timer) window.clearTimeout(timer);
  }
  const data = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (res.status === 401) onUnauthorized();
  if (!res.ok) throw new Error(data?.message || `Request failed (${res.status})`);
  return data;
}

/** Downloads an authenticated file (works without cookies). */
export async function downloadWithAuth(url: string, filename: string) {
  const res = await fetch(withToken(url), { headers: authHeaders() });
  if (!res.ok) throw new Error(res.status === 401 ? "Please sign in again." : "Download failed.");
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------------- formatting helpers ---------------- */

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function timecode(sec: number): string {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const f = Math.floor((sec % 1) * 30);
  return `${m}:${s.toString().padStart(2, "0")}.${f.toString().padStart(2, "0")}`;
}

export function clock(sec: number): string {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function shortDur(sec: number): string {
  if (sec >= 3600) return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
  return clock(sec);
}

export function bytes(b: number): string {
  if (!b) return "0 MB";
  if (b >= 1e9) return `${(b / 1e9).toFixed(1)} GB`;
  return `${Math.round(b / 1e6)} MB`;
}

export function relTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} day${d > 1 ? "s" : ""} ago`;
  return new Date(iso).toLocaleDateString();
}

export function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong.";
}

import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getBackendToken, getWorkspaceCookie } from "./session";
import type { Me, Workspace } from "./types";

const API_URL = process.env.API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(public status: number, public detail: string) {
    super(detail);
  }
}

export function detailOf(body: unknown, status: number): string {
  if (body && typeof body === "object" && "detail" in body) {
    const d = (body as { detail: unknown }).detail;
    if (typeof d === "string") return d;
    if (Array.isArray(d)) {
      return d
        .map((e) => (e && typeof e === "object" && "msg" in e ? String((e as { msg: unknown }).msg) : String(e)))
        .join("; ");
    }
  }
  if (status >= 500) return "Something went wrong on our side. Try again in a moment.";
  return `Request failed (${status})`;
}

/** Raw call to the backend with the person's token. Used by the proxy route and by `api()`. */
export async function backendFetch(path: string, init: RequestInit & { workspaceId?: string | null } = {}) {
  const token = await getBackendToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const ws = init.workspaceId === undefined ? await currentWorkspaceId(token) : init.workspaceId;
  if (ws) headers.set("X-Workspace-Id", ws);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  return fetch(`${API_URL}${path.startsWith("/") ? path : `/${path}`}`, { ...init, headers, cache: "no-store" });
}

/** Server-side JSON fetch. Redirects to /login when the session is gone; throws ApiError otherwise. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getBackendToken();
  if (!token) redirect("/login");
  const res = await backendFetch(path, init);
  const text = await res.text();
  const body = text ? safeJson(text) : null;
  if (res.status === 401) redirect("/login?expired=1");
  if (res.status === 400 && detailOf(body, 400) === "Choose a workspace") redirect("/onboarding");
  if (!res.ok) throw new ApiError(res.status, detailOf(body, res.status));
  return body as T;
}

/** Like api(), but returns the error instead of throwing, for pages that render partial data. */
export async function apiSafe<T>(path: string): Promise<{ data: T | null; error: string | null }> {
  try {
    return { data: await api<T>(path), error: null };
  } catch (e) {
    if (e instanceof ApiError) return { data: null, error: e.detail };
    throw e;
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { detail: text.slice(0, 300) };
  }
}

/** The signed-in person and their workspaces, once per request. */
export const getMe = cache(async (): Promise<Me | null> => {
  const token = await getBackendToken();
  if (!token) return null;
  const res = await fetch(`${API_URL}/v1/me`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!res.ok) return null;
  return res.json();
});

async function currentWorkspaceId(token: string | null): Promise<string | null> {
  if (!token) return null;
  const me = await getMe();
  return pickWorkspace(me?.workspaces ?? [], await getWorkspaceCookie())?.id ?? null;
}

export function pickWorkspace(list: Workspace[], cookieId: string | null): Workspace | null {
  return list.find((w) => w.id === cookieId) ?? list[0] ?? null;
}

export async function getCurrentWorkspace(): Promise<Workspace | null> {
  const me = await getMe();
  return pickWorkspace(me?.workspaces ?? [], await getWorkspaceCookie());
}

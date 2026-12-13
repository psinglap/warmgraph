"use client";

/** Browser-side calls go through the Next proxy at /api/wg/*, which adds the session token and workspace. */
export class ClientApiError extends Error {
  constructor(public status: number, public detail: string) {
    super(detail);
  }
  /** 409 from AI endpoints means no model is connected: show a calm notice, not an error. */
  get isNoModel() {
    return this.status === 409 && /model|AI|Claude/i.test(this.detail);
  }
}

export async function wg<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api/wg/${path.replace(/^\//, "")}`, {
    method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
    headers: init.body !== undefined ? { "content-type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (res.status === 401 && typeof window !== "undefined") {
    window.location.assign(`${window.location.origin}/login?expired=1`);
  }
  if (!res.ok) {
    const detail =
      body && typeof body === "object" && "detail" in body && typeof (body as { detail: unknown }).detail === "string"
        ? (body as { detail: string }).detail
        : `Something went wrong (${res.status})`;
    throw new ClientApiError(res.status, detail);
  }
  return body as T;
}

export function errorText(e: unknown): string {
  if (e instanceof ClientApiError) return e.detail;
  if (e instanceof Error) return e.message;
  return "Something went wrong";
}

/** Copy text, then open the link in a new tab (single click: "Copy & open"). */
export async function copyAndOpen(text: string, url?: string | null) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* clipboard can be blocked; still open the link */
  }
  if (url) window.open(url, "_blank", "noopener,noreferrer");
}

export type NoticeError = { message: string; noModel?: boolean };

/** Turn any thrown error into something ApiNotice can show calmly. 409s about models/Gmail link to Settings. */
export function toNotice(e: unknown): NoticeError {
  if (e instanceof ClientApiError) {
    return { message: e.detail, noModel: e.status === 409 && /model|AI|Claude|Gmail|connect/i.test(e.detail) };
  }
  return { message: errorText(e) };
}

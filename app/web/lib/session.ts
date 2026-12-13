import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { getToken } from "next-auth/jwt";

export const WS_COOKIE = "wg_ws";

/** The backend API token for the signed-in person. Server-side only; never sent to the browser. */
export const getBackendToken = cache(async (): Promise<string | null> => {
  const h = await headers();
  const req = { headers: h };
  const secret = process.env.AUTH_SECRET;
  const cookieHeader = h.get("cookie") ?? "";
  const secureCookie = cookieHeader.includes("__Secure-authjs.session-token");
  const token = await getToken({ req, secret, secureCookie });
  const wg = token?.wg;
  return typeof wg === "string" && wg ? wg : null;
});

export async function getWorkspaceCookie(): Promise<string | null> {
  return (await cookies()).get(WS_COOKIE)?.value ?? null;
}

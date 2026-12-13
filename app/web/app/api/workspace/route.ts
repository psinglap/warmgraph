import { NextResponse } from "next/server";
import { getMe } from "@/lib/api";
import { WS_COOKIE } from "@/lib/session";

/** Switch the current workspace. The id must be one the person belongs to. */
export async function POST(req: Request) {
  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  const me = await getMe();
  if (!me) return NextResponse.json({ detail: "Sign in required" }, { status: 401 });
  if (!id || !me.workspaces.some((w) => w.id === id)) {
    return NextResponse.json({ detail: "You're not a member of that workspace" }, { status: 403 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(WS_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
}

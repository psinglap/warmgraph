import { NextResponse, type NextRequest } from "next/server";
import { backendFetch, detailOf } from "@/lib/api";
import { getBackendToken } from "@/lib/session";

type Ctx = { params: Promise<{ path: string[] }> };

async function proxy(req: NextRequest, { params }: Ctx) {
  if (!(await getBackendToken())) {
    return NextResponse.json({ detail: "Sign in required" }, { status: 401 });
  }
  const { path } = await params;
  const target = `/v1/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`;
  const hasBody = !["GET", "HEAD"].includes(req.method);
  const body = hasBody ? await req.text() : undefined;
  let res: Response;
  try {
    res = await backendFetch(target, {
      method: req.method,
      body: body || undefined,
      headers: body ? { "content-type": "application/json" } : undefined,
    });
  } catch {
    return NextResponse.json({ detail: "Warmgraph is unreachable right now. Try again in a moment." }, { status: 502 });
  }
  const text = await res.text();
  if (!res.ok) {
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = { detail: text.slice(0, 300) };
    }
    return NextResponse.json({ detail: detailOf(parsed, res.status) }, { status: res.status });
  }
  return new NextResponse(text || "null", {
    status: res.status,
    headers: { "content-type": res.headers.get("content-type") ?? "application/json" },
  });
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };

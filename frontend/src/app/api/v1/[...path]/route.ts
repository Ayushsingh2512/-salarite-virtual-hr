import type { NextRequest } from "next/server";
import { backendEndpoint, backendTimeout } from "@/lib/backend-upstream";

export const runtime = "nodejs";
export const maxDuration = 90;

const reads = [
  /^auth\/me$/,
  /^(assignees|employers|dashboard\/summary)$/,
  /^tasks(?:\/[1-9][0-9]{0,18}(?:\/updates)?)?$/,
  /^interviews(?:\/[1-9][0-9]{0,18})?$/,
  /^job-openings(?:\/[1-9][0-9]{0,18})?$/,
  /^candidates(?:\/[1-9][0-9]{0,18}(?:\/(history|interviews))?)?$/,
];
const writes = [
  /^(auth\/(login|logout)|tasks|interviews)$/,
  /^tasks\/[1-9][0-9]{0,18}\/cancel$/,
  /^interviews\/[1-9][0-9]{0,18}\/(start|complete|cancel)$/,
  /^(job-openings|candidates)$/,
  /^job-openings\/[1-9][0-9]{0,18}\/close$/,
  /^candidates\/[1-9][0-9]{0,18}\/stage$/,
];
const edits = [
  /^tasks\/[1-9][0-9]{0,18}(?:\/metadata)?$/,
  /^interviews\/[1-9][0-9]{0,18}(?:\/feedback)?$/,
  /^(job-openings|candidates)\/[1-9][0-9]{0,18}$/,
];

const responseHeaders = { "Cache-Control": "no-store" };

async function forward(request: NextRequest, context: RouteContext<"/api/v1/[...path]">) {
  const { path } = await context.params;
  if (path.some((segment) => !/^[a-z0-9-]+$/.test(segment))) {
    return Response.json({ detail: "Route not found" }, { status: 404, headers: responseHeaders });
  }
  const route = path.join("/");
  const allowed = request.method === "GET" ? reads : request.method === "POST" ? writes : edits;
  if (!allowed.some((pattern) => pattern.test(route))) {
    return Response.json({ detail: "Route not found" }, { status: 404, headers: responseHeaders });
  }

  try {
    const upstream = backendEndpoint("/api/v1/" + route);
    upstream.search = request.nextUrl.search;
    const headers = new Headers();
    for (const name of ["accept", "content-type", "cookie", "origin"]) {
      const value = request.headers.get(name);
      if (value !== null) headers.set(name, value);
    }

    const result = await fetch(upstream, {
      method: request.method,
      headers,
      body: request.method === "GET" ? undefined : await request.text(),
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.any([request.signal, backendTimeout(12_000)]),
    });

    if (result.status !== 204 && !result.headers.get("content-type")?.startsWith("application/json")) {
      await result.body?.cancel();
      return unavailable();
    }

    const outgoing = new Headers(responseHeaders);
    for (const name of ["content-type", "retry-after", "www-authenticate"]) {
      const value = result.headers.get(name);
      if (value !== null) outgoing.set(name, value);
    }
    for (const cookie of result.headers.getSetCookie()) outgoing.append("Set-Cookie", cookie);
    return new Response(result.body, { status: result.status, headers: outgoing });
  } catch {
    return unavailable();
  }
}

function unavailable() {
  return Response.json(
    { detail: "The workspace API is unavailable. Try again shortly." },
    { status: 503, headers: responseHeaders },
  );
}

export { forward as GET, forward as POST, forward as PATCH };

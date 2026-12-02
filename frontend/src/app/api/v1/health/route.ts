import { NextResponse } from "next/server";
import { backendEndpoint, backendTimeout } from "@/lib/backend-upstream";

export const runtime = "nodejs";
export const maxDuration = 90;

const headers = { "Cache-Control": "no-store" };

function unavailable() {
  return NextResponse.json({ status: "unavailable" }, { status: 503, headers });
}

export async function GET(request: Request) {
  try {
    const response = await fetch(backendEndpoint("/api/v1/health"), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([request.signal, backendTimeout(5_000)]),
    });

    if (!response.ok) {
      await response.body?.cancel();
      return unavailable();
    }

    const health: unknown = await response.json();
    if (!health || typeof health !== "object" || !("status" in health) || health.status !== "ok") {
      return unavailable();
    }

    return NextResponse.json({ status: health.status }, { headers });
  } catch {
    return unavailable();
  }
}

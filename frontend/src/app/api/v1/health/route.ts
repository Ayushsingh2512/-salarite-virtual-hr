import { NextResponse } from "next/server";

const headers = { "Cache-Control": "no-store" };

function unavailable() {
  return NextResponse.json({ status: "unavailable" }, { status: 503, headers });
}

export async function GET() {
  try {
    const baseUrl = process.env.BACKEND_URL || "http://127.0.0.1:8000";
    const response = await fetch(new URL("/api/v1/health", baseUrl), {
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });

    if (!response.ok) {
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

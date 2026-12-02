export function backendEndpoint(path: string) {
  const baseUrl = process.env.BACKEND_URL;
  const endpoint = new URL(path, baseUrl || "http://127.0.0.1:8000");
  if (process.env.VERCEL === "1" && endpoint.protocol !== "https:") {
    throw new Error("BACKEND_URL must be an HTTPS URL on Vercel");
  }
  return endpoint;
}

export function backendTimeout(localMilliseconds: number) {
  // Render Free can take about a minute to wake up.
  return AbortSignal.timeout(process.env.VERCEL === "1" ? 75_000 : localMilliseconds);
}

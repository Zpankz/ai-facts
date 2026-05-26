import { NextResponse } from "next/server";
import { readSession, writeSession } from "@/lib/auth/session";
import { refreshAccessToken } from "@/lib/auth/openai-oauth";

export const runtime = "nodejs";

/**
 * Forces a refresh of the OpenAI access token. Returns the new expiresAt so
 * the worker can plan its next refresh. Called by the agent worker when it
 * sees a 401 from the realtime API.
 */
export async function POST() {
  const s = await readSession();
  if (!s) return NextResponse.json({ error: "no session" }, { status: 401 });
  try {
    const tok = await refreshAccessToken(s.refreshToken);
    const merged = {
      accessToken: tok.access_token,
      refreshToken: tok.refresh_token || s.refreshToken,
      expiresAt: Date.now() + tok.expires_in * 1000,
      scope: tok.scope ?? s.scope,
      sub: s.sub,
      email: s.email,
      obtainedAt: Date.now(),
    };
    await writeSession(merged);
    return NextResponse.json({ expiresAt: merged.expiresAt }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { mintLiveKitToken } from "@/lib/livekit/token";
import { encryptMetadata } from "@/lib/livekit/metadata";
import { readSession, writeSession } from "@/lib/auth/session";
import { refreshAccessToken } from "@/lib/auth/openai-oauth";

export const runtime = "nodejs";

/**
 * Mints a LiveKit JWT for the browser to join a fresh room, attaches the
 * encrypted OpenAI access token as the participant's metadata so the agent
 * worker can act on the user's behalf without touching browser cookies.
 *
 * Refreshes the OpenAI token if it's < 60s from expiry.
 */
export async function POST(req: NextRequest) {
  const session = await readSession();
  if (!session) {
    return NextResponse.json({ error: "not signed in" }, { status: 401 });
  }

  let accessToken = session.accessToken;
  if (session.expiresAt - Date.now() < 60_000) {
    try {
      const tok = await refreshAccessToken(session.refreshToken);
      await writeSession({
        ...session,
        accessToken: tok.access_token,
        refreshToken: tok.refresh_token || session.refreshToken,
        expiresAt: Date.now() + tok.expires_in * 1000,
        obtainedAt: Date.now(),
      });
      accessToken = tok.access_token;
    } catch (err) {
      return NextResponse.json(
        { error: "token refresh failed: " + (err instanceof Error ? err.message : err) },
        { status: 500 },
      );
    }
  }

  const room = `facts-${randomBytes(6).toString("hex")}`;
  const identity = session.sub || `user-${randomBytes(4).toString("hex")}`;
  const appOrigin = (() => {
    const proto = req.headers.get("x-forwarded-proto") ?? "http";
    const host = req.headers.get("host");
    return `${proto}://${host}`;
  })();

  const metadata = encryptMetadata({
    openaiAccessToken: accessToken,
    appOrigin,
    agentToken: process.env.AGENT_SHARED_TOKEN ?? "",
    mcpServers: (process.env.MCP_SERVERS ?? "")
      .split(",").map((s) => s.trim()).filter(Boolean),
    voice: process.env.REALTIME_VOICE ?? "verse",
    model: process.env.REALTIME_MODEL ?? "gpt-realtime-2",
  });

  try {
    const { token, url } = mintLiveKitToken({
      identity,
      name: session.email,
      room,
      metadata,
      ttlSeconds: 60 * 60,
      grant: { roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true },
    });
    return NextResponse.json({ token, url, room, identity }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

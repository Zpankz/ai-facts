import { NextResponse, type NextRequest } from "next/server";
import { consumePkce, exchangeCodeForToken } from "@/lib/auth/openai-oauth";
import { writeSession } from "@/lib/auth/session";

export const runtime = "nodejs";

function callbackUrl(req: NextRequest): string {
  const override = process.env.OPENAI_OAUTH_REDIRECT_URI;
  if (override) return override;
  const proto = req.headers.get("x-forwarded-proto") ?? "http";
  const host = req.headers.get("host");
  return `${proto}://${host}/api/auth/openai/callback`;
}

export async function GET(req: NextRequest) {
  const u = new URL(req.url);
  const code = u.searchParams.get("code");
  const state = u.searchParams.get("state");
  const error = u.searchParams.get("error");

  if (error) {
    return NextResponse.redirect(new URL(`/?oauth_error=${encodeURIComponent(error)}`, req.url));
  }
  if (!code || !state) {
    return NextResponse.json({ error: "missing code or state" }, { status: 400 });
  }

  const pkce = await consumePkce();
  if (!pkce) {
    return NextResponse.json({ error: "missing PKCE cookies (expired?)" }, { status: 400 });
  }
  if (pkce.state !== state) {
    return NextResponse.json({ error: "state mismatch" }, { status: 400 });
  }

  try {
    const tok = await exchangeCodeForToken({
      code,
      state,
      verifier: pkce.verifier,
      redirectUri: callbackUrl(req),
    });
    // Decode the JWT id_token sub claim if present, else leave blank.
    let sub = "";
    let email: string | undefined;
    if (tok.id_token) {
      const parts = tok.id_token.split(".");
      if (parts.length === 3) {
        try {
          const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
          sub = typeof payload.sub === "string" ? payload.sub : "";
          email = typeof payload.email === "string" ? payload.email : undefined;
        } catch {
          /* ignore */
        }
      }
    }
    await writeSession({
      accessToken: tok.access_token,
      refreshToken: tok.refresh_token,
      expiresAt: Date.now() + tok.expires_in * 1000,
      scope: tok.scope ?? "",
      sub,
      email,
      obtainedAt: Date.now(),
    });
    return NextResponse.redirect(new URL("/", req.url));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

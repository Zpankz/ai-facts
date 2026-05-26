import { NextResponse, type NextRequest } from "next/server";
import { buildAuthorizeUrl } from "@/lib/auth/openai-oauth";

export const runtime = "nodejs";

function callbackUrl(req: NextRequest): string {
  const override = process.env.OPENAI_OAUTH_REDIRECT_URI;
  if (override) return override;
  const proto = req.headers.get("x-forwarded-proto") ?? "http";
  const host = req.headers.get("host");
  return `${proto}://${host}/api/auth/openai/callback`;
}

export async function GET(req: NextRequest) {
  try {
    const url = await buildAuthorizeUrl({ redirectUri: callbackUrl(req) });
    return NextResponse.redirect(url, 302);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function GET() {
  const s = await readSession();
  if (!s) return NextResponse.json({ signedIn: false }, { status: 200 });
  return NextResponse.json(
    { signedIn: true, email: s.email, sub: s.sub, expiresAt: s.expiresAt },
    { status: 200 },
  );
}

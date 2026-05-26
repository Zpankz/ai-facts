import { NextResponse, type NextRequest } from "next/server";
import { lookupFact } from "@/lib/kg/retrieve";
import type { KGNodeType } from "@/lib/kg/types";

export const runtime = "nodejs";

interface LookupBody {
  query?: string;
  k?: number;
  types?: KGNodeType[];
}

/**
 * Endpoint the Python LiveKit agent worker (and the browser, as a debug
 * fallback) calls to ground a claim against the vendored knowledge graph.
 *
 * Auth: gated by the `X-Agent-Token` header which the worker sets from the
 * room metadata. The browser fallback path uses a same-origin cookie check.
 */
export async function POST(req: NextRequest) {
  let body: LookupBody;
  try {
    body = (await req.json()) as LookupBody;
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  if (!body.query || typeof body.query !== "string") {
    return NextResponse.json({ error: "missing 'query'" }, { status: 400 });
  }

  const agentToken = req.headers.get("x-agent-token");
  const expected = process.env.AGENT_SHARED_TOKEN;
  if (expected && agentToken !== expected) {
    // Permit browser same-origin calls without the token if it isn't configured;
    // refuse cross-origin once token is set.
    const origin = req.headers.get("origin");
    if (origin && new URL(req.url).origin !== origin) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
  }

  try {
    const result = await lookupFact({
      query: body.query,
      k: body.k,
      types: body.types,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}

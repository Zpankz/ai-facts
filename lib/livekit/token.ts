/**
 * LiveKit access-token minter. Implements the v2 LiveKit JWT format directly
 * (no SDK dependency) so the Next.js bundle stays light.
 *
 * Spec:
 *   header  = { alg: "HS256", typ: "JWT" }
 *   payload = {
 *     iss: <api-key>, sub: <identity>, nbf, iat, exp,
 *     name?: <display name>,
 *     video: { roomJoin: true, room, canPublish, canSubscribe, canPublishData },
 *     metadata?: <string>
 *   }
 *   sig     = HMAC-SHA256(secret, base64url(header) + "." + base64url(payload))
 */

import { createHmac } from "node:crypto";

export interface LiveKitGrant {
  roomJoin?: boolean;
  room?: string;
  canPublish?: boolean;
  canSubscribe?: boolean;
  canPublishData?: boolean;
  /** When true the agent worker can be dispatched into the room. */
  roomAdmin?: boolean;
}

export interface MintTokenArgs {
  identity: string;
  name?: string;
  room: string;
  ttlSeconds?: number;
  grant?: LiveKitGrant;
  /** Stored as the participant's metadata. The Python agent reads this. */
  metadata?: string;
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export function mintLiveKitToken(args: MintTokenArgs): { token: string; url: string } {
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const url = process.env.LIVEKIT_URL;
  if (!apiKey || !apiSecret || !url) {
    throw new Error("LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_URL must be set");
  }

  const now = Math.floor(Date.now() / 1000);
  const ttl = args.ttlSeconds ?? 60 * 60; // 1 hour default
  const grant: Required<LiveKitGrant> = {
    roomJoin: args.grant?.roomJoin ?? true,
    room: args.room,
    canPublish: args.grant?.canPublish ?? true,
    canSubscribe: args.grant?.canSubscribe ?? true,
    canPublishData: args.grant?.canPublishData ?? true,
    roomAdmin: args.grant?.roomAdmin ?? false,
  };

  const payload: Record<string, unknown> = {
    iss: apiKey,
    sub: args.identity,
    nbf: now - 5,
    iat: now,
    exp: now + ttl,
    video: grant,
  };
  if (args.name) payload.name = args.name;
  if (args.metadata) payload.metadata = args.metadata;

  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  const sig = b64url(createHmac("sha256", apiSecret).update(`${header}.${body}`).digest());

  return { token: `${header}.${body}.${sig}`, url };
}

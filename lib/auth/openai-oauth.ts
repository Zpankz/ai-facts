/**
 * PKCE helpers for the OpenAI "Sign in with ChatGPT" developer OAuth flow.
 *
 * Endpoints (subject to OpenAI's current public OAuth surface — override via
 * the `OPENAI_OAUTH_*_URL` env vars):
 *   - authorize: https://auth.openai.com/oauth/authorize
 *   - token:     https://auth.openai.com/oauth/token
 *
 * Scope: "realtime offline_access" — `realtime` lets us call the realtime
 * API with the user's token; `offline_access` returns a refresh_token.
 */

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

const PKCE_COOKIE = "oa_pkce";
const STATE_COOKIE = "oa_state";

export const OPENAI_OAUTH_AUTHORIZE_URL =
  process.env.OPENAI_OAUTH_AUTHORIZE_URL ?? "https://auth.openai.com/oauth/authorize";
export const OPENAI_OAUTH_TOKEN_URL =
  process.env.OPENAI_OAUTH_TOKEN_URL ?? "https://auth.openai.com/oauth/token";

export function b64url(buf: Buffer): string {
  return buf
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export function generateVerifier(): string {
  return b64url(randomBytes(32));
}

export function challengeFromVerifier(verifier: string): string {
  return b64url(createHash("sha256").update(verifier).digest());
}

export function generateState(): string {
  return b64url(randomBytes(16));
}

function clientId(): string {
  const id = process.env.OPENAI_OAUTH_CLIENT_ID;
  if (!id) throw new Error("OPENAI_OAUTH_CLIENT_ID env var is required");
  return id;
}

function clientSecret(): string {
  const s = process.env.OPENAI_OAUTH_CLIENT_SECRET;
  if (!s) throw new Error("OPENAI_OAUTH_CLIENT_SECRET env var is required");
  return s;
}

export interface BuildAuthorizeUrlArgs {
  redirectUri: string;
  scope?: string;
}

export async function buildAuthorizeUrl(args: BuildAuthorizeUrlArgs): Promise<string> {
  const verifier = generateVerifier();
  const challenge = challengeFromVerifier(verifier);
  const state = generateState();

  const store = await cookies();
  const secure = process.env.NODE_ENV === "production";
  store.set({
    name: PKCE_COOKIE, value: verifier, httpOnly: true, secure, sameSite: "lax",
    path: "/", maxAge: 600,
  });
  store.set({
    name: STATE_COOKIE, value: state, httpOnly: true, secure, sameSite: "lax",
    path: "/", maxAge: 600,
  });

  const u = new URL(OPENAI_OAUTH_AUTHORIZE_URL);
  u.searchParams.set("client_id", clientId());
  u.searchParams.set("redirect_uri", args.redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", args.scope ?? "realtime offline_access");
  u.searchParams.set("code_challenge", challenge);
  u.searchParams.set("code_challenge_method", "S256");
  u.searchParams.set("state", state);
  return u.toString();
}

export interface ExchangeCodeArgs {
  code: string;
  redirectUri: string;
  state: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  scope?: string;
  id_token?: string;
}

export async function consumePkce(): Promise<{ verifier: string; state: string } | null> {
  const store = await cookies();
  const verifier = store.get(PKCE_COOKIE)?.value;
  const state = store.get(STATE_COOKIE)?.value;
  store.delete(PKCE_COOKIE);
  store.delete(STATE_COOKIE);
  if (!verifier || !state) return null;
  return { verifier, state };
}

export async function exchangeCodeForToken(args: ExchangeCodeArgs & { verifier: string }): Promise<TokenResponse> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: args.code,
    redirect_uri: args.redirectUri,
    client_id: clientId(),
    client_secret: clientSecret(),
    code_verifier: args.verifier,
  });
  const res = await fetch(OPENAI_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`token exchange failed ${res.status}: ${txt.slice(0, 400)}`);
  }
  return (await res.json()) as TokenResponse;
}

export async function refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId(),
    client_secret: clientSecret(),
  });
  const res = await fetch(OPENAI_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`refresh failed ${res.status}: ${txt.slice(0, 400)}`);
  }
  return (await res.json()) as TokenResponse;
}

export { PKCE_COOKIE, STATE_COOKIE };

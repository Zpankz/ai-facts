/**
 * Encrypted session cookie for the OpenAI OAuth ("Sign in with ChatGPT")
 * tokens. The browser never sees the access or refresh tokens — they live
 * in an httpOnly cookie that this module encrypts with `SESSION_ENC_KEY`.
 */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "oa_session";
const ALG = "aes-256-gcm";
const KEY_LEN = 32;
const IV_LEN = 12;

export interface OpenAISessionToken {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // unix ms
  scope: string;
  sub: string;
  email?: string;
  obtainedAt: number;
}

function key(): Buffer {
  const enc = process.env.SESSION_ENC_KEY;
  if (!enc) {
    throw new Error(
      "SESSION_ENC_KEY env var is required (32 random bytes, base64-encoded)",
    );
  }
  const buf = Buffer.from(enc, "base64");
  if (buf.length !== KEY_LEN) {
    throw new Error(`SESSION_ENC_KEY must decode to ${KEY_LEN} bytes`);
  }
  return buf;
}

export function encryptSession(value: OpenAISessionToken): string {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALG, key(), iv);
  const plaintext = Buffer.from(JSON.stringify(value), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ciphertext]).toString("base64");
}

export function decryptSession(payload: string): OpenAISessionToken | null {
  try {
    const all = Buffer.from(payload, "base64");
    const iv = all.subarray(0, IV_LEN);
    const tag = all.subarray(IV_LEN, IV_LEN + 16);
    const ciphertext = all.subarray(IV_LEN + 16);
    const decipher = createDecipheriv(ALG, key(), iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return JSON.parse(plaintext.toString("utf8")) as OpenAISessionToken;
  } catch {
    return null;
  }
}

export async function readSession(): Promise<OpenAISessionToken | null> {
  const store = await cookies();
  const c = store.get(COOKIE_NAME);
  if (!c?.value) return null;
  return decryptSession(c.value);
}

export async function writeSession(token: OpenAISessionToken): Promise<void> {
  const store = await cookies();
  store.set({
    name: COOKIE_NAME,
    value: encryptSession(token),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

export { COOKIE_NAME as SESSION_COOKIE_NAME };

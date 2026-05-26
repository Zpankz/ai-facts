/**
 * Encrypted room-metadata payload exchanged between the Next.js backend and
 * the Python agent worker. Contains the OpenAI OAuth access token + the
 * shared lookup-tool auth header. Encrypted with `AGENT_METADATA_KEY` (32
 * random bytes, base64-encoded) so a malicious participant in the room
 * cannot decrypt the access token if they snoop on metadata.
 *
 * The worker decrypts with the same key (held in its own env var).
 */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALG = "aes-256-gcm";
const KEY_LEN = 32;
const IV_LEN = 12;

export interface AgentMetadata {
  /** OpenAI OAuth access token, used as the Bearer for Realtime API calls. */
  openaiAccessToken: string;
  /** Public app origin so the worker can call /api/kg/lookup. */
  appOrigin: string;
  /** Shared bearer used between the worker and /api/kg/lookup. */
  agentToken: string;
  /** Allowed MCP server URLs the worker should bridge into the tool list. */
  mcpServers: string[];
  /** Voice id the realtime model should use. */
  voice: string;
  /** Realtime model id (e.g. gpt-realtime-2). */
  model: string;
}

function key(): Buffer {
  const raw = process.env.AGENT_METADATA_KEY;
  if (!raw) throw new Error("AGENT_METADATA_KEY env var is required");
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== KEY_LEN) throw new Error(`AGENT_METADATA_KEY must decode to ${KEY_LEN} bytes`);
  return buf;
}

export function encryptMetadata(m: AgentMetadata): string {
  const iv = randomBytes(IV_LEN);
  const c = createCipheriv(ALG, key(), iv);
  const plain = Buffer.from(JSON.stringify(m), "utf8");
  const ct = Buffer.concat([c.update(plain), c.final()]);
  const tag = c.getAuthTag();
  return "v1:" + Buffer.concat([iv, tag, ct]).toString("base64");
}

export function decryptMetadata(payload: string): AgentMetadata | null {
  if (!payload.startsWith("v1:")) return null;
  try {
    const buf = Buffer.from(payload.slice(3), "base64");
    const iv = buf.subarray(0, IV_LEN);
    const tag = buf.subarray(IV_LEN, IV_LEN + 16);
    const ct = buf.subarray(IV_LEN + 16);
    const d = createDecipheriv(ALG, key(), iv);
    d.setAuthTag(tag);
    const pt = Buffer.concat([d.update(ct), d.final()]);
    return JSON.parse(pt.toString("utf8")) as AgentMetadata;
  } catch {
    return null;
  }
}

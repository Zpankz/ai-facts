"""Decrypts the AES-GCM metadata payload Next.js attaches to the LiveKit
participant token. Mirrors `lib/livekit/metadata.ts` on the Next.js side.
"""

from __future__ import annotations

import base64
import json
from dataclasses import dataclass
from typing import List

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


@dataclass
class AgentMetadata:
    openai_access_token: str
    app_origin: str
    agent_token: str
    mcp_servers: List[str]
    voice: str
    model: str


def decrypt_metadata(payload: str, key_b64: str) -> AgentMetadata:
    if not payload.startswith("v1:"):
        raise ValueError("unrecognised metadata version")
    raw = base64.b64decode(payload[3:])
    iv = raw[:12]
    tag = raw[12:28]
    ct = raw[28:]
    key = base64.b64decode(key_b64)
    if len(key) != 32:
        raise ValueError("AGENT_METADATA_KEY must decode to 32 bytes")
    aesgcm = AESGCM(key)
    plain = aesgcm.decrypt(iv, ct + tag, None)
    obj = json.loads(plain.decode("utf-8"))
    return AgentMetadata(
        openai_access_token=obj["openaiAccessToken"],
        app_origin=obj["appOrigin"],
        agent_token=obj.get("agentToken", ""),
        mcp_servers=list(obj.get("mcpServers", [])),
        voice=obj.get("voice", "verse"),
        model=obj.get("model", "gpt-realtime-2"),
    )

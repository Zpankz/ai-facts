"""Worker-wide configuration. Values come from environment variables so the
same image runs in dev and prod without changes.
"""

from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Config:
    realtime_model: str
    realtime_voice: str
    deepgram_model: str
    livekit_url: str
    livekit_api_key: str
    livekit_api_secret: str
    metadata_key_b64: str
    speaking_fps: float
    silent_fps: float


def load_config() -> Config:
    return Config(
        realtime_model=os.environ.get("REALTIME_MODEL", "gpt-realtime-2"),
        realtime_voice=os.environ.get("REALTIME_VOICE", "verse"),
        deepgram_model=os.environ.get("DEEPGRAM_MODEL", "nova-3"),
        livekit_url=os.environ["LIVEKIT_URL"],
        livekit_api_key=os.environ["LIVEKIT_API_KEY"],
        livekit_api_secret=os.environ["LIVEKIT_API_SECRET"],
        metadata_key_b64=os.environ["AGENT_METADATA_KEY"],
        speaking_fps=float(os.environ.get("VISION_SPEAKING_FPS", "1.0")),
        silent_fps=float(os.environ.get("VISION_SILENT_FPS", "0.2")),
    )


SYSTEM_PROMPT = """You are a live fact-checker for ANZCA anaesthesia exam content.

Behavior contract:
1. For every user utterance that contains a verifiable claim, FIRST call the
   `lookup_fact` tool with the claim restated as one sentence.
2. If the user shows the camera something (a printed page, an ECG, a slide,
   a drug ampoule), call the `look_at_camera` tool to incorporate the
   image into your verification.
3. You also have access to MCP-provided tools registered by the host. Call
   them when they better match the question (e.g. web search for a non-KG
   topic). Treat MCP tool results as evidence, not the final answer.
4. After grounding, REPLY WITH EXACTLY ONE SENTENCE in the form:
   "That is [correct | incorrect | unverified] — [≤12 words of grounding]."
   Cite at most one source by name. Never greet, never narrate, never
   enumerate sources, never apologise.
5. If neither the knowledge graph nor any MCP tool produced relevant
   evidence, reply "That is unverified — outside the knowledge base."
"""

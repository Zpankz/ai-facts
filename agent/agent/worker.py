"""LiveKit Agents entrypoint. One invocation = one room session."""

from __future__ import annotations

import logging
import os
from typing import List

from livekit.agents import (
    AgentSession,
    JobContext,
    WorkerOptions,
    cli,
    RoomInputOptions,
)
from livekit.agents.voice import VoiceActivityVideoSampler
from livekit.plugins import openai, silero

from .assistant import build_assistant
from .captions import CaptionsPublisher
from .config import load_config
from .kg_tool import KGToolContext
from .mcp_bridge import build_mcp_clients
from .metadata import decrypt_metadata
from .vision import VisionBuffer

log = logging.getLogger("agent.worker")


async def entrypoint(ctx: JobContext) -> None:
    cfg = load_config()
    await ctx.connect()

    # Wait for the first remote participant so we can read their metadata.
    participant = await ctx.wait_for_participant()
    if not participant.metadata:
        raise RuntimeError("Joining participant has no metadata; cannot start agent")

    meta = decrypt_metadata(participant.metadata, cfg.metadata_key_b64)
    log.info("agent: decrypted metadata for participant %s", participant.identity)

    # gpt-realtime-2 owns audio I/O. The OpenAI plugin accepts the access
    # token as `api_key` — it's used as the Bearer header, so an OAuth
    # access token works in place of an sk-* key.
    realtime_llm = openai.realtime.RealtimeModel(
        model=meta.model or cfg.realtime_model,
        voice=meta.voice or cfg.realtime_voice,
        api_key=meta.openai_access_token,
        modalities=["audio", "text"],
    )

    # MCP servers from metadata → tool list.
    mcp_servers = await build_mcp_clients(meta.mcp_servers)

    # Vision: buffer latest frame on demand.
    vision = VisionBuffer()
    await vision.attach()

    # Deepgram side-STT for browser captions.
    captions = CaptionsPublisher(model=cfg.deepgram_model)
    await captions.attach()

    kg_ctx = KGToolContext(app_origin=meta.app_origin, agent_token=meta.agent_token)

    agent = build_assistant(kg_ctx=kg_ctx, vision=vision)

    session = AgentSession(
        llm=realtime_llm,
        vad=silero.VAD.load(),
        # mcp_servers param name varies by version; pass as kwarg so older
        # builds simply ignore it. The framework merges these tools with
        # the agent's locally-defined ones.
        mcp_servers=mcp_servers,  # type: ignore[arg-type]
        video_sampler=VoiceActivityVideoSampler(
            speaking_fps=cfg.speaking_fps,
            silent_fps=cfg.silent_fps,
        ),
    )

    await session.start(
        room=ctx.room,
        agent=agent,
        room_input_options=RoomInputOptions(video_enabled=True),
    )
    log.info("agent: session started in room %s", ctx.room.name)


def main() -> None:
    logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"))
    cli.run_app(WorkerOptions(entrypoint_fnc=entrypoint))


if __name__ == "__main__":
    main()

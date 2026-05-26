"""The Assistant Agent class — instructions, vision wiring, tool list."""

from __future__ import annotations

import logging
from typing import Iterable, List

from livekit.agents import Agent

from .config import SYSTEM_PROMPT
from .kg_tool import KGToolContext
from .vision import VisionBuffer

log = logging.getLogger("agent.assistant")


def build_assistant(
    kg_ctx: KGToolContext,
    vision: VisionBuffer,
    extra_tools: Iterable[object] | None = None,
) -> Agent:
    """Assemble the Agent with the system prompt, the lookup_fact tool,
    the look_at_camera vision tool, and any MCP-merged tools the caller
    has already converted into function tools.
    """
    tools: List[object] = [
        kg_ctx.lookup_tool(),
        vision.tool(),
    ]
    if extra_tools:
        tools.extend(extra_tools)

    agent = Agent(
        instructions=SYSTEM_PROMPT,
        tools=tools,  # type: ignore[arg-type]
    )
    return agent

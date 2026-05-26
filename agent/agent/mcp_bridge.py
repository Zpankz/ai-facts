"""Bridges remote MCP servers into the agent's tool list. Each URL parsed
from the joining participant's metadata is registered with livekit-agents'
built-in MCP client; the framework merges those tools with the worker's
locally-defined `@function_tool`s into a single tool list visible to the
realtime model.

The exact import surface for MCP in livekit-agents 1.5 is stable but
its constructor name varies slightly between point releases — we try the
documented import first and fall back gracefully so the worker keeps
running even when MCP support is unavailable.
"""

from __future__ import annotations

import logging
from typing import Iterable, List

log = logging.getLogger("agent.mcp_bridge")


async def build_mcp_clients(urls: Iterable[str]) -> List[object]:
    """Instantiate one MCP client per URL. Returns the clients in a form
    the AgentSession constructor accepts via its `mcp_servers=` parameter.
    """
    clients: List[object] = []
    urls = [u for u in urls if u]
    if not urls:
        return clients

    try:
        from livekit.agents import mcp  # type: ignore
    except Exception as e:
        log.warning("livekit-agents MCP support not available (%s); skipping", e)
        return clients

    for url in urls:
        try:
            # Most URLs are HTTP MCP servers. stdio: prefix → spawn subprocess.
            if url.startswith("stdio:"):
                cmd = url[len("stdio:"):]
                client = mcp.MCPServerStdio(command=cmd)  # type: ignore[attr-defined]
            else:
                client = mcp.MCPServerHTTP(url=url)  # type: ignore[attr-defined]
            clients.append(client)
            log.info("mcp: registered %s", url)
        except Exception as e:
            log.exception("mcp: failed to register %s: %s", url, e)
    return clients

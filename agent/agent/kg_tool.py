"""Knowledge-graph lookup tool exposed to the realtime model.

The worker calls back to the Next.js `/api/kg/lookup` endpoint rather than
shipping the graph JSON into the container. This keeps the worker's
memory footprint small and lets the graph be hot-swapped without
redeploying the agent.
"""

from __future__ import annotations

import logging
from typing import List, Optional

import httpx
from livekit.agents import function_tool

log = logging.getLogger("agent.kg_tool")


class KGToolContext:
    """Created per-session; holds the app origin + shared token so the tool
    closure can authenticate calls to the Next.js side without globals.
    """

    def __init__(self, app_origin: str, agent_token: str) -> None:
        self.app_origin = app_origin.rstrip("/")
        self.agent_token = agent_token

    def lookup_tool(self):
        origin = self.app_origin
        token = self.agent_token

        @function_tool(
            name="lookup_fact",
            description=(
                "Retrieve grounded context from the ANZCA anaesthesia "
                "knowledge graph (ketamine-nightmares). Call this BEFORE "
                "stating any verdict on a user claim. Returns the top-k "
                "most relevant nodes with their text excerpts."
            ),
        )
        async def lookup_fact(
            query: str,
            k: int = 5,
            types: Optional[List[str]] = None,
        ) -> str:
            """Query the knowledge graph.

            Args:
                query: The user's claim restated as a single sentence.
                k: Number of hits to return (1-12, default 5).
                types: Optional node-type filter (e.g. ["claim", "document"]).
            """
            payload: dict = {"query": query, "k": k}
            if types:
                payload["types"] = types
            headers = {"content-type": "application/json"}
            if token:
                headers["x-agent-token"] = token
            try:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    res = await client.post(
                        f"{origin}/api/kg/lookup",
                        json=payload,
                        headers=headers,
                    )
                res.raise_for_status()
                data = res.json()
                ctx = data.get("contextBlock") or "(no context returned)"
                return ctx
            except Exception as e:
                log.exception("lookup_fact failed: %s", e)
                return f"(lookup_fact error: {e})"

        return lookup_fact

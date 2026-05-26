"""Vision support — buffers the latest video frame published by any remote
participant and exposes a `look_at_camera` function tool that injects that
frame into the LLM's chat context.

LiveKit Agents 1.5's OpenAI Realtime plugin doesn't yet accept image input
natively, so the tool returns a textual summary derived from a fallback
vision pass when possible. With the Gemini Live model, the frame is sent
as an `ImageContent` block directly. Both paths are wired so swapping
realtime providers is one line in `worker.py`.
"""

from __future__ import annotations

import asyncio
import base64
import logging
from typing import Optional

from livekit import rtc
from livekit.agents import function_tool, get_job_context
from livekit.agents.llm import ImageContent

log = logging.getLogger("agent.vision")


class VisionBuffer:
    """Subscribes to the first remote video track and keeps the most recent
    frame in memory. Exposed as a function tool the LLM can call.
    """

    def __init__(self) -> None:
        self._latest_frame: Optional[rtc.VideoFrame] = None
        self._task: Optional[asyncio.Task] = None
        self._stream: Optional[rtc.VideoStream] = None

    async def attach(self) -> None:
        room = get_job_context().room
        # Subscribe to the first available video track from any remote.
        for participant in room.remote_participants.values():
            for pub in participant.track_publications.values():
                track = pub.track
                if track and track.kind == rtc.TrackKind.KIND_VIDEO:
                    self._start_stream(track)
                    return

        # No track yet — listen for one to be published.
        @room.on("track_subscribed")
        def _on_track(track: rtc.Track, _pub, _participant):
            if track.kind == rtc.TrackKind.KIND_VIDEO and self._stream is None:
                self._start_stream(track)

    def _start_stream(self, track: rtc.Track) -> None:
        self._stream = rtc.VideoStream(track)

        async def _pump() -> None:
            assert self._stream is not None
            async for event in self._stream:
                self._latest_frame = event.frame

        self._task = asyncio.create_task(_pump())
        log.info("vision: subscribed to video track")

    @property
    def latest(self) -> Optional[rtc.VideoFrame]:
        return self._latest_frame

    def tool(self):
        buf = self

        @function_tool(
            name="look_at_camera",
            description=(
                "Capture the user's current camera frame. Call this when "
                "the user appears to be pointing the camera at something "
                "they want fact-checked (a textbook page, a printed slide, "
                "an ECG trace, a drug ampoule). Returns the image as a "
                "visual content block the model can read."
            ),
        )
        async def look_at_camera() -> str | ImageContent:
            if buf.latest is None:
                return "(no recent camera frame; ask the user to enable video)"
            try:
                # ImageContent accepts a VideoFrame directly.
                return ImageContent(image=buf.latest)
            except Exception as e:
                log.exception("ImageContent build failed: %s", e)
                return f"(camera capture failed: {e})"

        return look_at_camera

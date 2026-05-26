"""Side-channel Deepgram STT — runs in parallel with the realtime model so
the browser can display live captions of what the user just said. The
realtime model still owns the audio path; Deepgram's output is published
as LiveKit data packets so the UI's CaptionsStrip component can render it.
"""

from __future__ import annotations

import json
import logging
from typing import Optional

from livekit import rtc
from livekit.agents import get_job_context
from livekit.plugins import deepgram

log = logging.getLogger("agent.captions")


class CaptionsPublisher:
    """Subscribes to the first remote audio track and streams it through
    Deepgram; pushes each transcript event to the room as a data packet.
    """

    def __init__(self, model: str = "nova-3", language: str = "en") -> None:
        self._stt = deepgram.STT(model=model, language=language)
        self._task = None
        self._stream: Optional[rtc.AudioStream] = None

    async def attach(self) -> None:
        room = get_job_context().room

        async def _subscribe(track: rtc.Track):
            if track.kind != rtc.TrackKind.KIND_AUDIO:
                return
            stream = rtc.AudioStream(track)
            self._stream = stream
            stt_session = self._stt.stream()

            async def _forward_audio():
                async for frame_event in stream:
                    stt_session.push_frame(frame_event.frame)

            async def _publish_transcripts():
                async for evt in stt_session:
                    text = getattr(evt, "alternatives", [None])[0]
                    raw = text.text if text is not None else getattr(evt, "text", None)
                    is_final = getattr(evt, "is_final", False)
                    if not raw:
                        continue
                    packet = json.dumps({
                        "type": "caption",
                        "text": raw,
                        "isFinal": bool(is_final),
                    }).encode("utf-8")
                    try:
                        await room.local_participant.publish_data(
                            packet, kind=rtc.DataPacketKind.KIND_LOSSY, topic="captions",
                        )
                    except Exception as e:
                        log.debug("publish caption failed: %s", e)

            import asyncio
            self._task = asyncio.gather(_forward_audio(), _publish_transcripts())

        for participant in room.remote_participants.values():
            for pub in participant.track_publications.values():
                if pub.track:
                    await _subscribe(pub.track)

        @room.on("track_subscribed")
        def _on_track(track: rtc.Track, _pub, _participant):
            import asyncio
            asyncio.create_task(_subscribe(track))

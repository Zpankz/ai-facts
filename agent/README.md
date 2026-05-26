# ai-facts-agent

Python LiveKit Agents worker for the ai-facts realtime voice fact-checker.

## What it does

When a browser joins a LiveKit room minted by `app/api/livekit/token`, this
worker:

1. **Decrypts the participant's metadata** to recover the user's OpenAI
   OAuth access token + the app origin + the list of MCP servers to bridge.
2. **Connects gpt-realtime-2** with that access token as the Bearer
   credential. The realtime model owns audio I/O end-to-end.
3. **Runs Deepgram Nova-3 in parallel** as a side STT and publishes each
   transcript fragment to the room as a `captions` data packet so the
   browser can render a live caption strip.
4. **Bridges every MCP server URL** in the metadata into the agent's tool
   list via livekit-agents' built-in MCP client. MCP-provided tools
   coexist with the locally-defined `lookup_fact` and `look_at_camera`
   function tools.
5. **Subscribes to the user's video track** and buffers the most recent
   frame. The realtime model can call `look_at_camera` to fact-check
   something the user holds up to the camera.
6. **Grounds every claim against the knowledge graph** by calling
   `<app_origin>/api/kg/lookup` from the `lookup_fact` function tool.

## Run locally

```bash
uv sync
LIVEKIT_URL=wss://... LIVEKIT_API_KEY=... LIVEKIT_API_SECRET=... \
AGENT_METADATA_KEY=$(openssl rand -base64 32) \
DEEPGRAM_API_KEY=... \
uv run python -m agent dev
```

`dev` mode connects on demand whenever a participant joins a room.

## Deploy

```bash
docker build -t ai-facts-agent .
docker run --rm \
  -e LIVEKIT_URL=... -e LIVEKIT_API_KEY=... -e LIVEKIT_API_SECRET=... \
  -e AGENT_METADATA_KEY=... -e DEEPGRAM_API_KEY=... \
  ai-facts-agent start
```

Targets: Fly.io, Render, Cloud Run — anywhere that can run a long-running
Python process with outbound WebSocket access.

## Required env

- `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`
- `AGENT_METADATA_KEY` — 32 random bytes, base64-encoded; matches the
  same env var on the Next.js side.
- `DEEPGRAM_API_KEY` — for the side STT.

## Optional env

- `REALTIME_MODEL` (default `gpt-realtime-2`)
- `REALTIME_VOICE` (default `verse`)
- `DEEPGRAM_MODEL` (default `nova-3`)
- `VISION_SPEAKING_FPS` (default `1.0`)
- `VISION_SILENT_FPS` (default `0.2`)
- `LOG_LEVEL` (default `INFO`)

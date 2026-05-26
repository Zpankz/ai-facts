"""LiveKit Agents worker for the ai-facts realtime fact-checker.

Architecture
------------
- gpt-realtime-2 owns audio in/out (native multimodal realtime model).
- Deepgram Nova-3 runs in parallel as a side STT, publishing transcript
  data-packets back to the browser so the captions strip stays in sync
  with what the model is hearing.
- The OpenAI access token used as the realtime model's bearer is decrypted
  from the joining participant's metadata — so the worker never reads the
  user's session cookie directly.
- MCP servers declared in metadata are bridged into the agent's tool list
  alongside locally-defined function tools (lookup_fact, look_at_camera).
- Vision: latest video frame is buffered via rtc.VideoStream so the agent
  can call `look_at_camera` to fact-check a slide or ECG the user holds up.
"""

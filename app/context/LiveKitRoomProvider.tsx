"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Room,
  RoomEvent,
  Track,
  type RemoteTrack,
  type RemoteParticipant,
  type DataPacket_Kind,
  ConnectionState,
  createLocalVideoTrack,
  type LocalVideoTrack,
} from "livekit-client";

export interface CaptionEvent {
  text: string;
  isFinal: boolean;
  timestamp: number;
}

interface RoomContextValue {
  room: Room | null;
  connectionState: ConnectionState;
  /** Most recent caption fragments from the worker's Deepgram side-STT. */
  captions: CaptionEvent[];
  /** Connect to a freshly-minted LiveKit room. */
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  /** Toggle local camera publish. */
  toggleCamera: () => Promise<void>;
  cameraEnabled: boolean;
  cameraTrack: LocalVideoTrack | null;
  error: string | null;
}

const Ctx = createContext<RoomContextValue | null>(null);

export function useLiveKit(): RoomContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLiveKit must be used within LiveKitRoomProvider");
  return v;
}

export default function LiveKitRoomProvider({ children }: { children: React.ReactNode }) {
  const [room, setRoom] = useState<Room | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>(ConnectionState.Disconnected);
  const [captions, setCaptions] = useState<CaptionEvent[]>([]);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraTrack, setCameraTrack] = useState<LocalVideoTrack | null>(null);
  const [error, setError] = useState<string | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const connect = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/livekit/token", { method: "POST" });
      if (!res.ok) throw new Error(`token mint failed: ${res.status}`);
      const { token, url } = (await res.json()) as { token: string; url: string };

      const r = new Room({ adaptiveStream: true, dynacast: true });

      r.on(RoomEvent.ConnectionStateChanged, (s) => setConnectionState(s));
      r.on(RoomEvent.DataReceived, (payload: Uint8Array, _participant?: RemoteParticipant, _kind?: DataPacket_Kind, topic?: string) => {
        if (topic !== "captions") return;
        try {
          const evt = JSON.parse(new TextDecoder().decode(payload)) as {
            type: string; text: string; isFinal: boolean;
          };
          if (evt.type !== "caption" || !evt.text) return;
          setCaptions((prev) => {
            const next = [...prev, { text: evt.text, isFinal: evt.isFinal, timestamp: Date.now() }];
            return next.slice(-30);
          });
        } catch {
          /* ignore non-JSON packets */
        }
      });
      r.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (track.kind === Track.Kind.Audio) {
          const el = (audioElRef.current ??= document.createElement("audio"));
          el.autoplay = true;
          el.style.display = "none";
          if (!el.parentNode) document.body.appendChild(el);
          track.attach(el);
        }
      });

      await r.connect(url, token);
      await r.localParticipant.setMicrophoneEnabled(true);

      setRoom(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const disconnect = useCallback(async () => {
    if (room) {
      await room.disconnect();
      setRoom(null);
      setCaptions([]);
      setCameraEnabled(false);
      setCameraTrack(null);
    }
  }, [room]);

  const toggleCamera = useCallback(async () => {
    if (!room) return;
    if (cameraEnabled && cameraTrack) {
      await room.localParticipant.unpublishTrack(cameraTrack);
      cameraTrack.stop();
      setCameraTrack(null);
      setCameraEnabled(false);
      return;
    }
    try {
      const track = await createLocalVideoTrack({ resolution: { width: 1280, height: 720 } });
      await room.localParticipant.publishTrack(track);
      setCameraTrack(track);
      setCameraEnabled(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [room, cameraEnabled, cameraTrack]);

  useEffect(() => () => { void room?.disconnect(); }, [room]);

  const value = useMemo<RoomContextValue>(() => ({
    room, connectionState, captions, connect, disconnect, toggleCamera,
    cameraEnabled, cameraTrack, error,
  }), [room, connectionState, captions, connect, disconnect, toggleCamera, cameraEnabled, cameraTrack, error]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

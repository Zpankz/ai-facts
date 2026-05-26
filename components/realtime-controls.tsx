"use client";

import { useEffect, useState } from "react";
import { ConnectionState } from "livekit-client";
import { Mic, MicOff, Video, VideoOff, Phone, PhoneOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLiveKit } from "@/app/context/LiveKitRoomProvider";

export default function RealtimeControls() {
  const { room, connectionState, connect, disconnect, toggleCamera, cameraEnabled, error } = useLiveKit();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/openai/me");
        const j = (await res.json()) as { signedIn: boolean };
        if (alive) setSignedIn(j.signedIn);
      } catch {
        if (alive) setSignedIn(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const connected = connectionState === ConnectionState.Connected;
  const connecting = connectionState === ConnectionState.Connecting || connectionState === ConnectionState.Reconnecting;

  if (signedIn === false) {
    return (
      <div className="flex flex-col items-center gap-3">
        <p className="text-sm text-muted-foreground">Sign in with ChatGPT to start the realtime fact-checker.</p>
        <a
          href="/api/auth/openai/start"
          className="bg-zinc-900 px-4 py-2 rounded-md text-zinc-50 hover:bg-zinc-950 dark:bg-zinc-100 dark:text-zinc-900"
        >
          Sign in with ChatGPT
        </a>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex flex-row items-center gap-2">
        {!connected ? (
          <Button onClick={() => void connect()} disabled={connecting}>
            <Phone size={16} className="mr-2" />
            {connecting ? "Connecting…" : "Start"}
          </Button>
        ) : (
          <Button variant="destructive" onClick={() => void disconnect()}>
            <PhoneOff size={16} className="mr-2" /> End
          </Button>
        )}
        <Button
          variant="outline" size="icon"
          disabled={!connected}
          onClick={() => void room?.localParticipant.setMicrophoneEnabled(!room?.localParticipant.isMicrophoneEnabled)}
          aria-label="Toggle microphone"
        >
          {room?.localParticipant.isMicrophoneEnabled ? <Mic size={18} /> : <MicOff size={18} />}
        </Button>
        <Button
          variant="outline" size="icon"
          disabled={!connected}
          onClick={() => void toggleCamera()}
          aria-label="Toggle camera"
        >
          {cameraEnabled ? <Video size={18} /> : <VideoOff size={18} />}
        </Button>
      </div>
      <div className="text-xs text-muted-foreground">
        Status: <span className="font-mono">{connectionState}</span>
      </div>
      {error && <div className="text-xs text-red-500">{error}</div>}
    </div>
  );
}

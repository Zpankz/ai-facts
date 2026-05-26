"use client";

import { useLiveKit } from "@/app/context/LiveKitRoomProvider";

export default function CaptionsStrip() {
  const { captions } = useLiveKit();
  if (!captions.length) {
    return (
      <div className="text-sm text-muted-foreground italic h-12">
        Listening for your voice…
      </div>
    );
  }
  const recent = captions.slice(-3);
  return (
    <div className="w-full space-y-1">
      {recent.map((c, i) => (
        <div
          key={`${c.timestamp}-${i}`}
          className={`text-base ${c.isFinal ? "text-foreground" : "text-muted-foreground italic"}`}
        >
          {c.text}
        </div>
      ))}
    </div>
  );
}

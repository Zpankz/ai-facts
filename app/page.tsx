"use client";

import AppLayout from "@/components/app-layout";
import RealtimeLayout from "@/components/realtime-layout";

// `realtime` (default) uses the LiveKit + gpt-realtime-2 voice agent.
// `text` falls back to the original Deepgram + GPT-4o-mini text flow.
const mode = (process.env.NEXT_PUBLIC_FACTCHECK_MODE ?? "realtime").toLowerCase();

export default function Home() {
  if (mode === "text") return <AppLayout />;
  return <RealtimeLayout />;
}

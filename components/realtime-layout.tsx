"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import Link from "next/link";
import CaptionsStrip from "./captions-strip";
import RealtimeControls from "./realtime-controls";
import { GitIcon, VercelIcon } from "./icons";
import { useLiveKit } from "@/app/context/LiveKitRoomProvider";

/**
 * RealtimeLayout — the new fact-checker UI built on LiveKit Agents +
 * gpt-realtime-2 + Deepgram captions. The realtime model owns audio
 * in/out; the captions strip just mirrors what Deepgram heard so the
 * user can see their own speech land. Verdicts arrive as the model's
 * synthesised voice and are reflected in the conversation log below.
 */
export default function RealtimeLayout() {
  const { cameraTrack, cameraEnabled, connectionState } = useLiveKit();
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!cameraTrack || !videoEl) return;
    cameraTrack.attach(videoEl);
    return () => {
      cameraTrack.detach(videoEl);
    };
  }, [cameraTrack, videoEl]);

  return (
    <div className="min-h-screen bg-muted p-4 relative">
      <div className="max-w-2xl w-full mx-auto flex flex-col items-center gap-6 pt-8">
        <header className="text-center">
          <h1 className="text-2xl font-semibold">Anaesthesia Fact-Checker</h1>
          <p className="text-sm text-muted-foreground mt-2">
            Speak any claim from the ANZCA syllabus. The agent grounds it
            against the knowledge graph and replies in one sentence.
          </p>
        </header>

        <RealtimeControls />

        {cameraEnabled && (
          <video
            ref={setVideoEl}
            autoPlay
            muted
            playsInline
            className="rounded-lg w-64 h-36 bg-black object-cover border border-border"
          />
        )}

        <div className="w-full bg-background border border-border rounded-lg p-4 min-h-32">
          <div className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
            Live captions (Deepgram)
          </div>
          <CaptionsStrip />
        </div>

        <div className="w-full bg-background border border-border rounded-lg p-4">
          <div className="text-xs uppercase tracking-wide text-muted-foreground mb-2">
            How it works
          </div>
          <ol className="text-sm space-y-1 list-decimal list-inside">
            <li>Browser publishes mic (and optionally camera) to LiveKit.</li>
            <li>Worker connects gpt-realtime-2 with your OAuth token.</li>
            <li>Every claim triggers <code>lookup_fact</code> against the graph.</li>
            <li>Hold something up to the camera to trigger <code>look_at_camera</code>.</li>
            <li>The verdict comes back as a one-sentence spoken reply.</li>
          </ol>
        </div>

        <motion.div
          className="flex flex-row gap-4 items-center justify-between fixed bottom-6 text-xs"
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
        >
          <Link
            target="_blank"
            href="https://github.com/zpankz/ai-facts"
            className="flex flex-row gap-2 items-center border px-2 py-1.5 rounded-md bg-white hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            <GitIcon />
            View Source Code
          </Link>
          <Link
            target="_blank"
            href="https://vercel.com/templates/next.js/ai-facts"
            className="flex flex-row gap-2 items-center bg-zinc-900 px-2 py-1.5 rounded-md text-zinc-50 hover:bg-zinc-950 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-50"
          >
            <VercelIcon size={14} />
            Deploy with Vercel
          </Link>
        </motion.div>
      </div>
    </div>
  );
}

import classNames from "classnames";
import { Toaster } from "@/components/ui/sonner";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";

import { DeepgramContextProvider } from "./context/DeepgramContextProvider";
import { MicrophoneContextProvider } from "./context/MicrophoneContextProvider";
import LiveKitRoomProvider from "./context/LiveKitRoomProvider";

import "./globals.css";

import type { Metadata, Viewport } from "next";

export const viewport: Viewport = {
  themeColor: "#000000",
  initialScale: 1,
  width: "device-width",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://ai-facts.vercel.app"),
  title: "AI Facts",
  description:
    "Realtime voice fact-checker grounded by a knowledge graph (gpt-realtime-2 + Deepgram + LiveKit Agents)",
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-dvh">
      <body
        className={`h-full ${classNames(
          GeistMono.className,
          GeistSans.className,
        )}`}
      >
        <LiveKitRoomProvider>
          <MicrophoneContextProvider>
            <DeepgramContextProvider>{children}</DeepgramContextProvider>
          </MicrophoneContextProvider>
        </LiveKitRoomProvider>
        <Toaster />
      </body>
    </html>
  );
}

"use client";

import { useEffect, useRef } from "react";

export default function GameView() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let game: { dispose(): void } | null = null;
    let cancelled = false;
    // Three.js only loads in the browser, after the page is on screen.
    import("@/game/engine").then(({ Game }) => {
      if (!cancelled && host.current) {
        game = new Game(host.current);
        if (location.search.includes("debug")) (window as unknown as { __hn: unknown }).__hn = game;
      }
    });
    return () => {
      cancelled = true;
      game?.dispose();
    };
  }, []);

  return (
    <main className="hn-root" ref={host}>
      <noscript>High Noon needs JavaScript and WebGL.</noscript>
    </main>
  );
}

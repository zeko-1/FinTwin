"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export function WorkspaceFilm() {
  const path = usePathname();
  const active = !/\/(login|welcome|print)\/?$/.test(path);
  const film = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = film.current;
    if (!video || !active) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      if (motion.matches || document.hidden) {
        video.pause();
        return;
      }
      if (!video.getAttribute("src")) video.src = "/fin-workspace-current.mp4";
      void video.play().catch(() => {});
    };
    const show = () => (video.dataset.playing = "true");
    video.addEventListener("playing", show);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      video.removeEventListener("playing", show);
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      video.pause();
    };
  }, [active]);

  if (!active) return null;
  return (
    <video
      className="ft-workspace-film"
      ref={film}
      muted
      loop
      playsInline
      preload="none"
    />
  );
}

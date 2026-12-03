"use client";

import { useEffect, useRef, useState } from "react";

export function AuthFilm() {
  const player = useRef<HTMLVideoElement>(null);
  const [visibleFrame, setVisibleFrame] = useState<
    "waiting" | "video" | "still"
  >("waiting");

  useEffect(() => {
    const video = player.current;
    if (!video) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame: number | undefined;

    const showStill = () => setVisibleFrame("still");
    const showVideo = () => {
      if (preference.matches) return;
      if (typeof video.requestVideoFrameCallback === "function") {
        frame = video.requestVideoFrameCallback(() => setVisibleFrame("video"));
      } else {
        setVisibleFrame("video");
      }
    };

    const loadFilm = () => {
      if (preference.matches) {
        video.pause();
        if (frame !== undefined) video.cancelVideoFrameCallback(frame);
        showStill();
        return;
      }
      if (!video.getAttribute("src")) video.src = "/fin-palette-loop.mp4";
      void video.play().catch(showStill);
    };

    video.addEventListener("playing", showVideo);
    video.addEventListener("error", showStill);
    loadFilm();
    preference.addEventListener("change", loadFilm);
    return () => {
      if (frame !== undefined) video.cancelVideoFrameCallback(frame);
      video.removeEventListener("playing", showVideo);
      video.removeEventListener("error", showStill);
      preference.removeEventListener("change", loadFilm);
      video.pause();
    };
  }, []);

  return (
    <div className="ft-auth-film" aria-hidden="true" data-frame={visibleFrame}>
      <video ref={player} muted loop playsInline preload="none" />
    </div>
  );
}

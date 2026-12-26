import { useCallback, useEffect, useRef, useState } from "react";
import {
  exitAppFullscreen,
  isBrowserFullscreen,
  requestAppFullscreen,
  subscribeFullscreenChange,
} from "@/lib/fullscreen";

export function useTvMode() {
  const [tvMode, setTvMode] = useState(false);
  const [browserFullscreen, setBrowserFullscreen] = useState(false);
  const enteredFullscreen = useRef(false);

  useEffect(() => {
    const sync = () => {
      const active = isBrowserFullscreen();
      setBrowserFullscreen(active);
      if (active) {
        enteredFullscreen.current = true;
        return;
      }
      if (enteredFullscreen.current) {
        enteredFullscreen.current = false;
        setTvMode(false);
      }
    };
    sync();
    return subscribeFullscreenChange(sync);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("is-tv-mode", tvMode);
    return () => document.documentElement.classList.remove("is-tv-mode");
  }, [tvMode]);

  useEffect(() => {
    return () => {
      void exitAppFullscreen();
    };
  }, []);

  const enterTvMode = useCallback(() => {
    setTvMode(true);
    void requestAppFullscreen().then((ok) => {
      if (ok && isBrowserFullscreen()) enteredFullscreen.current = true;
    });
  }, []);

  const exitTvMode = useCallback(() => {
    enteredFullscreen.current = false;
    setTvMode(false);
    void exitAppFullscreen();
  }, []);

  const toggleTvMode = useCallback(() => {
    if (tvMode) exitTvMode();
    else enterTvMode();
  }, [enterTvMode, exitTvMode, tvMode]);

  const reenterFullscreen = useCallback(() => {
    void requestAppFullscreen().then((ok) => {
      if (ok && isBrowserFullscreen()) enteredFullscreen.current = true;
    });
  }, []);

  return {
    tvMode,
    browserFullscreen,
    enterTvMode,
    exitTvMode,
    toggleTvMode,
    reenterFullscreen,
  };
}

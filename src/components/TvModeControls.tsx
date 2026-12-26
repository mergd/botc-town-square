import {
  BookOpen,
  CornersIn,
  CornersOut,
  Crown,
  SpeakerHigh,
  SpeakerSlash,
} from "@phosphor-icons/react";

export function TvModeControls({
  browserFullscreen,
  soundOn,
  isInGame,
  activeDrawer,
  onToggleSound,
  onToggleDrawer,
  onExitTv,
  onReenterFullscreen,
}: {
  browserFullscreen: boolean;
  soundOn: boolean;
  isInGame: boolean;
  activeDrawer: "none" | "host" | "script";
  onToggleSound: () => void;
  onToggleDrawer: (target: "host" | "script") => void;
  onExitTv: () => void;
  onReenterFullscreen: () => void;
}) {
  return (
    <div className={`tv-mode-controls ${browserFullscreen ? "" : "is-windowed"}`}>
      {isInGame && (
        <>
          <button
            type="button"
            className={`tv-mode-ctrl ${activeDrawer === "script" ? "is-active" : ""}`}
            aria-pressed={activeDrawer === "script"}
            aria-label="Script"
            onClick={() => onToggleDrawer("script")}
          >
            <BookOpen size={16} aria-hidden />
          </button>
          <button
            type="button"
            className={`tv-mode-ctrl ${activeDrawer === "host" ? "is-active" : ""}`}
            aria-pressed={activeDrawer === "host"}
            aria-label="Host controls"
            onClick={() => onToggleDrawer("host")}
          >
            <Crown size={16} weight={activeDrawer === "host" ? "fill" : "regular"} aria-hidden />
          </button>
        </>
      )}
      <button
        type="button"
        className="tv-mode-ctrl"
        aria-pressed={soundOn}
        aria-label={soundOn ? "Mute" : "Unmute"}
        onClick={onToggleSound}
      >
        {soundOn ? <SpeakerHigh size={16} /> : <SpeakerSlash size={16} />}
      </button>
      {!browserFullscreen && (
        <button
          type="button"
          className="tv-mode-ctrl is-emphasis"
          aria-label="Enter fullscreen"
          onClick={onReenterFullscreen}
        >
          <CornersOut size={16} aria-hidden />
          <span>Fullscreen</span>
        </button>
      )}
      <button
        type="button"
        className="tv-mode-ctrl is-exit"
        aria-label="Exit TV mode"
        onClick={onExitTv}
      >
        <CornersIn size={16} aria-hidden />
        <span>Exit TV</span>
      </button>
    </div>
  );
}

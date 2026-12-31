import { useEffect, useRef } from "react";
import { playClocktowerChime, prefetchHostLines, speakHostLine, stopHostSpeech } from "@/lib/hostAudio";
import type { HostView } from "@/engine/types";

const NIGHT_LINE = ["Darkness returns to Ravenswood Bluff.", "Check your phones."];
const GAMEOVER_GOOD_LINE = "Game over. Good wins!";
const GAMEOVER_EVIL_LINE = "Game over. Evil wins!";

const FIXED_HOST_LINES: (string | string[])[] = [
  NIGHT_LINE,
  GAMEOVER_GOOD_LINE,
  GAMEOVER_EVIL_LINE,
];

export function useHostCues(view: HostView | null, lobbyPhase: string | undefined, enabled: boolean) {
  const previousView = useRef<HostView | null>(null);
  const previousPhase = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    prefetchHostLines(FIXED_HOST_LINES);
  }, [enabled]);

  useEffect(() => () => stopHostSpeech(), []);

  useEffect(() => {
    const phase = view?.phase ?? lobbyPhase ?? null;
    const lastPhase = previousPhase.current;
    const lastView = previousView.current;
    previousPhase.current = phase;
    if (view) previousView.current = view;
    if (!enabled || !phase || !lastPhase) return;

    const restarted =
      Boolean(view?.startedAt) &&
      Boolean(lastView?.startedAt) &&
      view?.startedAt !== lastView?.startedAt;

    if (phase === "night" && (lastPhase !== "night" || restarted)) {
      playClocktowerChime("night");
      speakHostLine(NIGHT_LINE);
      return;
    }

    if (phase === "dawn" && lastPhase !== "dawn") {
      playClocktowerChime("dawn");
      return;
    }

    const shot = view?.lastSlayerShot ?? null;
    const lastShotId = lastView?.lastSlayerShot?.id ?? null;
    if (shot && shot.id !== lastShotId) {
      playClocktowerChime("slayer");
      return;
    }

    if (phase === "gameover" && lastPhase !== "gameover") {
      playClocktowerChime(view?.winner === "good" ? "winGood" : "winEvil");
      speakHostLine(view?.winner === "good" ? GAMEOVER_GOOD_LINE : GAMEOVER_EVIL_LINE);
      return;
    }

    if (phase === "execution" && lastPhase !== "execution") {
      playClocktowerChime("subtle");
      return;
    }

    if (
      view?.executionMessage &&
      view.executionMessage !== lastView?.executionMessage &&
      phase !== "night" &&
      phase !== "dawn"
    ) {
      playClocktowerChime("subtle");
      return;
    }

    const nominationId = view?.currentNomination?.nomineeId ?? null;
    const lastNominationId = lastView?.currentNomination?.nomineeId ?? null;
    if (nominationId && nominationId !== lastNominationId) {
      playClocktowerChime("subtle");
    }
  }, [view, lobbyPhase, enabled]);
}

import { useEffect, useRef } from "react";
import { playClocktowerChime, prefetchHostLines, speakHostLine, stopHostSpeech } from "@/lib/hostAudio";
import type { HostView } from "@/engine/types";

const NIGHT_LINES = [
  ["Night falls over the town.", "Eyes down, and check your phones."],
  ["The sun sets.", "Close your eyes and check your phones."],
  ["Darkness returns to Ravenswood Bluff.", "Check your phones."],
];

const QUIET_DAWN_LINES = [
  ["Good morning, town. Wake up.", "The night was quiet — no one died."],
  ["Dawn breaks. Everyone look up.", "Everyone survived the night."],
];

const FIXED_HOST_LINES = [...NIGHT_LINES, ...QUIET_DAWN_LINES];

function formatNameList(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
}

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
      const nightIndex = Math.max(0, (view?.nightNumber ?? 1) - 1);
      speakHostLine(NIGHT_LINES[nightIndex % NIGHT_LINES.length]!);
      return;
    }

    if (phase === "dawn" && lastPhase !== "dawn") {
      playClocktowerChime("dawn");
      const deaths = view?.dawnDeaths ?? [];
      if (deaths.length === 0) {
        const dayIdx = Math.max(0, (view?.nightNumber ?? 1) - 1);
        speakHostLine(QUIET_DAWN_LINES[dayIdx % QUIET_DAWN_LINES.length]!);
      } else {
        const names = formatNameList(deaths.map((d) => d.name));
        speakHostLine([
          "Dawn breaks. Everyone wake up.",
          deaths.length === 1
            ? `${names} was found dead in the night.`
            : `${names} did not survive the night.`,
        ]);
      }
      return;
    }

    const shot = view?.lastSlayerShot ?? null;
    const lastShotId = lastView?.lastSlayerShot?.id ?? null;
    if (shot && shot.id !== lastShotId) {
      playClocktowerChime("slayer");
      speakHostLine([
        `Hold everything. ${shot.shooterName} claims the Slayer, and fires at ${shot.targetName}.`,
        shot.hit ? `${shot.targetName} drops dead!` : "Nothing happens.",
      ]);
      return;
    }

    if (phase === "gameover" && lastPhase !== "gameover") {
      playClocktowerChime("subtle");
      const winner = view?.winner === "good" ? "Good" : "Evil";
      speakHostLine([
        `Game over. ${winner} wins!`,
        view?.winReason ?? "",
      ]);
      return;
    }

    if (phase === "execution" && lastPhase !== "execution") {
      playClocktowerChime("subtle");
      if (view?.executionMessage) {
        speakHostLine(view.executionMessage);
      }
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

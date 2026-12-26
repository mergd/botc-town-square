import { useEffect, useRef } from "react";
import { playClocktowerChime, speakHostLine } from "@/lib/hostAudio";
import type { HostView } from "@/engine/types";

export function useHostCues(view: HostView | null, lobbyPhase: string | undefined, enabled: boolean) {
  const previousView = useRef<HostView | null>(null);
  const previousPhase = useRef<string | null>(null);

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
      speakHostLine("Night falls. Everyone check your phones.");
      return;
    }

    if (phase === "dawn" && lastPhase !== "dawn") {
      playClocktowerChime("dawn");
      const deaths = view?.dawnMessage || "No one died in the night.";
      speakHostLine(`Dawn breaks. Everyone look up. ${deaths}`);
      return;
    }

    const shot = view?.lastSlayerShot ?? null;
    const lastShotId = lastView?.lastSlayerShot?.id ?? null;
    if (shot && shot.id !== lastShotId) {
      playClocktowerChime("slayer");
      speakHostLine(
        `${shot.shooterName} claims the Slayer and shoots ${shot.targetName}. ${
          shot.hit ? `${shot.targetName} dies!` : "Nothing happens."
        }`,
      );
      return;
    }

    if (phase === "gameover" && lastPhase !== "gameover") {
      playClocktowerChime("subtle");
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

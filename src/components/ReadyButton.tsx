import { Button } from "@fldr/ui";
import { CheckCircle } from "@phosphor-icons/react";
import type { NightPrompt } from "@/engine/types";

const LABELS: Record<NightPrompt["kind"], string> = {
  sleep: "Ready",
  ready: "Ready",
  info: "Got it, I'm ready",
  evilInfo: "Got it, I'm ready",
  grimoire: "Got it, I'm ready",
  choose: "Confirm choice",
};

function waitingLabel(waitingCount: number) {
  if (waitingCount === 0) return "Ready";
  return `Ready — waiting on ${waitingCount} ${waitingCount === 1 ? "other" : "others"}`;
}

export function ReadyButton({
  kind,
  ready,
  completedRound,
  waitingCount,
  disabled,
  onConfirm,
}: {
  kind: NightPrompt["kind"];
  ready: boolean;
  completedRound: number | null;
  waitingCount: number;
  disabled: boolean;
  onConfirm: () => void;
}) {
  if (ready || completedRound !== null) {
    return (
      <div className="ready-done" role="status">
        <CheckCircle size={24} weight="fill" aria-hidden />
        {ready ? waitingLabel(waitingCount) : `Check-in ${completedRound} complete`}
      </div>
    );
  }
  return (
    <Button
      variant="primary"
      size="lg"
      className="mobile-cta-btn mt-3 w-full"
      disabled={disabled}
      onClick={onConfirm}
    >
      <CheckCircle size={20} weight="bold" aria-hidden />
      {LABELS[kind]}
    </Button>
  );
}

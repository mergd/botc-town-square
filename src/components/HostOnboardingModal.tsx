import { useState } from "react";
import { Sparkle, X } from "@phosphor-icons/react";
import { Button, Input } from "@fldr/ui";

export function HostOnboardingModal({
  code,
  onSaveName,
  onDismiss,
}: {
  code: string;
  onSaveName: (name: string) => Promise<void>;
  onDismiss: () => void;
}) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const trimmed = name.trim().slice(0, 32);
    if (!trimmed) {
      onDismiss();
      return;
    }
    setSaving(true);
    try {
      await onSaveName(trimmed);
      onDismiss();
    } catch {
      setSaving(false);
    }
  };

  return (
    <div className="onboard-backdrop" role="dialog" aria-modal="true" aria-labelledby="onboard-title">
      <div className="onboard-modal">
        <div className="onboard-head">
          <div className="onboard-title-row">
            <Sparkle size={18} weight="fill" aria-hidden />
            <h2 id="onboard-title" className="onboard-title">
              Room {code} is ready
            </h2>
          </div>
          <button
            type="button"
            className="slayer-panel-close"
            aria-label="Skip setup"
            onClick={onDismiss}
          >
            <X size={16} />
          </button>
        </div>

        <ol className="onboard-steps">
          <li>Put this screen on a TV or Discord share.</li>
          <li>Friends join from their phones with the QR or code <strong>{code}</strong>.</li>
          <li>Pick a script and start — nights, votes, and wins run automatically.</li>
        </ol>

        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Input
            label="Label this lobby (optional)"
            value={name}
            maxLength={32}
            autoFocus
            placeholder="Friday Game Night"
            onChange={(e) => setName(e.target.value)}
          />
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onDismiss}>
              Skip
            </Button>
            <Button type="submit" variant="primary" size="base" loading={saving}>
              {name.trim() ? "Save & continue" : "Got it"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

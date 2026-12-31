import { useEffect, useState } from "react";
import {
  ArrowCounterClockwise,
  Check,
  Crown,
  FastForward,
  Hand,
  Moon,
  Pause,
  PencilSimple,
  Play,
  Plus,
  Sun,
  X,
} from "@phosphor-icons/react";
import { Badge, Button, Collapsible, Input, Select, Switch } from "@fldr/ui";
import { ROLES } from "@/engine/roles";
import { getScript, SCRIPT_LIST } from "@/engine/scripts";
import { seatColor } from "@/lib/playerColor";
import type { ClientAction, PublicView, RoomSettings, ScriptId } from "@/engine/types";

const NIGHT_OPTIONS = [15, 20, 25, 30, 45];
const DISCUSSION_OPTIONS = [60, 90, 120, 180, 240, 300, 420, 600];
const VOTE_OPTIONS = [15, 30, 45, 60, 90, 120];
const NOMINATION_OPTIONS = [60, 90, 120, 180, 240, 300, 420, 600];

function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = seconds / 60;
  return Number.isInteger(minutes) ? `${minutes} min` : `${seconds}s`;
}

export function LobbyNameForm({
  value,
  onSave,
}: {
  value: string | null;
  onSave: (name: string | null) => Promise<void> | void;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(value ?? "");
  }, [value]);

  const trimmed = draft.trim().slice(0, 32);
  const current = (value ?? "").trim();
  const dirty = trimmed !== current;

  const submit = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    try {
      await onSave(trimmed || null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="lobby-name-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="min-w-0 flex-1">
        <Input
          label="Lobby nickname"
          value={draft}
          maxLength={32}
          placeholder="e.g. Friday Night Bluff"
          onChange={(e) => setDraft(e.target.value)}
        />
      </div>
      <Button
        type="submit"
        className="mobile-action-btn shrink-0"
        variant={dirty ? "primary" : "secondary"}
        size="base"
        loading={saving}
        disabled={!dirty}
      >
        Save
      </Button>
    </form>
  );
}

export function HostSettingsForm({
  settings,
  onChange,
}: {
  settings: RoomSettings;
  onChange: (patch: Partial<RoomSettings>) => void;
}) {
  const activeScript = getScript(settings.scriptId);
  return (
    <div className="grid gap-3">
      <div>
        <Select
          className="w-full"
          size="lg"
          label="Script"
          value={activeScript.id}
          renderValue={(value) => getScript(value as ScriptId).name}
          side="bottom"
          collisionPadding={12}
          onValueChange={(value) => value && onChange({ scriptId: value as ScriptId })}
        >
          {SCRIPT_LIST.map((script) => (
            <Select.Option key={script.id} value={script.id}>
              {script.name}
            </Select.Option>
          ))}
        </Select>
        <p className="mt-1 text-xs text-kumo-subtle">{activeScript.tagline}</p>
        <p className="mt-0.5 text-xs text-kumo-subtle">{activeScript.gameplayTip}</p>
      </div>
      <Select
        className="w-full"
        size="lg"
        label="Night window"
        value={String(settings.nightSeconds ?? 20)}
        renderValue={(value) => formatSeconds(Number(value))}
        side="bottom"
        collisionPadding={12}
        onValueChange={(value) => value && onChange({ nightSeconds: Number(value) })}
      >
        {NIGHT_OPTIONS.map((seconds) => (
          <Select.Option key={seconds} value={String(seconds)}>
            {formatSeconds(seconds)}
          </Select.Option>
        ))}
      </Select>
      <Select
        className="w-full"
        size="lg"
        label="Discussion"
        value={String(settings.discussionSeconds ?? 180)}
        renderValue={(value) => formatSeconds(Number(value))}
        side="bottom"
        collisionPadding={12}
        onValueChange={(value) => value && onChange({ discussionSeconds: Number(value) })}
      >
        {DISCUSSION_OPTIONS.map((seconds) => (
          <Select.Option key={seconds} value={String(seconds)}>
            {formatSeconds(seconds)}
          </Select.Option>
        ))}
      </Select>
      <Select
        className="w-full"
        size="lg"
        label="Nominations"
        value={String(settings.nominationSeconds ?? 180)}
        renderValue={(value) => formatSeconds(Number(value))}
        side="bottom"
        collisionPadding={12}
        onValueChange={(value) => value && onChange({ nominationSeconds: Number(value) })}
      >
        {NOMINATION_OPTIONS.map((seconds) => (
          <Select.Option key={seconds} value={String(seconds)}>
            {formatSeconds(seconds)}
          </Select.Option>
        ))}
      </Select>
      <Select
        className="w-full"
        size="lg"
        label="Vote"
        value={String(settings.voteSeconds ?? 45)}
        renderValue={(value) => formatSeconds(Number(value))}
        side="bottom"
        collisionPadding={12}
        onValueChange={(value) => value && onChange({ voteSeconds: Number(value) })}
      >
        {VOTE_OPTIONS.map((seconds) => (
          <Select.Option key={seconds} value={String(seconds)}>
            {formatSeconds(seconds)}
          </Select.Option>
        ))}
      </Select>
      <div className="flex flex-col gap-1">
        <Switch
          label="Teensyville"
          checked={Boolean(settings.teensyville)}
          onCheckedChange={(checked) => onChange({ teensyville: checked })}
        />
        {activeScript.teensyBannedRoles.length > 0 && (
          <p className="text-xs text-kumo-subtle">
            Hides evil team/bluffs and excludes{" "}
            {activeScript.teensyBannedRoles.map((id) => ROLES[id].name).join(", ")}.
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Switch
          label="Skip Outsiders & related roles"
          checked={Boolean(settings.skipOutsiders)}
          onCheckedChange={(checked) => onChange({ skipOutsiders: checked })}
        />
        <p className="text-xs text-kumo-subtle">
          Excludes Outsiders ({activeScript.outsiders.map((id) => ROLES[id].name).join(", ")})
          {activeScript.skipOutsiderExcludedRoles.length > 0
            ? ` plus ${activeScript.skipOutsiderExcludedRoles.map((id) => ROLES[id].name).join(" & ")}`
            : ""}
          .
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <Switch
          label="Allow Traveller late joins"
          checked={settings.allowTravellers !== false}
          onCheckedChange={(checked) => onChange({ allowTravellers: checked })}
        />
        <p className="text-xs text-kumo-subtle">
          Friends who arrive after the game starts can still watch, and may join as a Traveller while this is on.
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <Switch
          label="Auto-advance stragglers"
          checked={settings.nightAutoAdvance !== false}
          onCheckedChange={(checked) => onChange({ nightAutoAdvance: checked })}
        />
        <p className="text-xs text-kumo-subtle">
          Starts a 12s vote timer when 1–2 voters remain, auto-resolving on timeout.
        </p>
      </div>
    </div>
  );
}

export function HostGameControls({
  view,
  onAction,
}: {
  view: PublicView;
  onAction: (action: ClientAction) => Promise<unknown>;
}) {
  const [confirmRestart, setConfirmRestart] = useState(false);

  useEffect(() => {
    setConfirmRestart(false);
  }, [view.phase, view.startedAt]);

  const fire = (action: ClientAction) => {
    void onAction(action).catch(() => undefined);
  };

  return (
    <div className="flex flex-col gap-2.5">
      {view.phase === "dawn" && (
        <Button className="mobile-cta-btn w-full" variant="primary" size="lg" onClick={() => fire({ type: "advancePhase" })}>
          <Sun size={20} weight="bold" aria-hidden />
          Start Day {view.dayNumber + 1}
        </Button>
      )}
      {view.phase === "discussion" && (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              className="mobile-action-btn w-full"
              size="lg"
              variant="secondary"
              onClick={() => fire({ type: view.timer.paused ? "resumeDiscussion" : "pauseDiscussion" })}
            >
              {view.timer.paused ? <Play size={19} weight="bold" aria-hidden /> : <Pause size={19} weight="bold" aria-hidden />}
              {view.timer.paused ? "Resume" : "Pause"}
            </Button>
            <Button
              className="mobile-action-btn w-full"
              size="lg"
              variant="secondary"
              onClick={() => fire({ type: "addDiscussionMinute" })}
            >
              <Plus size={19} weight="bold" aria-hidden />
              1 min
            </Button>
          </div>
          <Button className="mobile-cta-btn w-full" variant="primary" size="lg" onClick={() => fire({ type: "openNominations" })}>
            <Hand size={20} weight="bold" aria-hidden />
            Open nominations
          </Button>
        </>
      )}
      {view.phase === "voting" && (
        <Button className="mobile-cta-btn w-full" variant="primary" size="lg" onClick={() => fire({ type: "advancePhase" })}>
          <FastForward size={20} weight="bold" aria-hidden />
          Finish vote now
        </Button>
      )}
      {view.phase === "execution" && (
        <Button className="mobile-cta-btn w-full" variant="primary" size="lg" onClick={() => fire({ type: "advancePhase" })}>
          <Moon size={20} weight="bold" aria-hidden />
          Start Night {view.nightNumber + 1}
        </Button>
      )}
      {view.phase === "nominations" && (
        <div className="grid grid-cols-2 gap-2.5">
          <Button
            className="mobile-action-btn w-full"
            size="lg"
            variant="secondary"
            onClick={() => fire({ type: "addDiscussionMinute" })}
          >
            <Plus size={19} weight="bold" aria-hidden />
            1 min
          </Button>
          <Button className="mobile-cta-btn w-full" variant="primary" size="lg" onClick={() => fire({ type: "endDay" })}>
            <Moon size={20} weight="bold" aria-hidden />
            End day
          </Button>
        </div>
      )}
      {view.phase === "discussion" && (
        <Button className="mobile-action-btn w-full" variant="outline" size="lg" onClick={() => fire({ type: "endDay" })}>
          <Moon size={19} weight="bold" aria-hidden />
          End day
        </Button>
      )}
      {view.phase === "night" && (
        <Button className="mobile-cta-btn w-full" variant="primary" size="lg" onClick={() => fire({ type: "skipNightWait" })}>
          <FastForward size={20} weight="bold" aria-hidden />
          End night now
        </Button>
      )}
      {view.phase !== "lobby" && view.phase !== "gameover" && view.nightNumber > 0 && (
        <Button
          className="mobile-action-btn w-full"
          variant="outline"
          size="lg"
          onClick={() => fire({ type: "rollbackNight" })}
        >
          <ArrowCounterClockwise size={18} weight="bold" aria-hidden />
          Rollback Night {view.nightNumber}
        </Button>
      )}
      {view.phase === "gameover" ? (
        <>
          <Button className="mobile-cta-btn w-full" variant="primary" size="lg" onClick={() => fire({ type: "restartGame" })}>
            <ArrowCounterClockwise size={20} weight="bold" aria-hidden />
            Redeal now
          </Button>
          <Button className="mobile-action-btn w-full" variant="secondary" size="lg" onClick={() => fire({ type: "playAgain" })}>
            Back to lobby
          </Button>
        </>
      ) : confirmRestart ? (
        <div className="restart-confirm">
          <div className="text-sm font-semibold">Restart this game?</div>
          <div className="flex flex-col gap-2">
            <Button
              className="mobile-action-btn w-full"
              variant="primary"
              size="lg"
              onClick={() => fire({ type: "restartGame" })}
            >
              Redeal now (same seats)
            </Button>
            <Button
              className="mobile-action-btn w-full"
              variant="secondary"
              size="lg"
              onClick={() => fire({ type: "playAgain" })}
            >
              Back to lobby
            </Button>
            <Button
              className="mobile-action-btn w-full"
              variant="outline"
              size="lg"
              onClick={() => setConfirmRestart(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button className="mobile-action-btn w-full" variant="secondary" size="lg" onClick={() => setConfirmRestart(true)}>
          <ArrowCounterClockwise size={19} weight="bold" aria-hidden />
          Restart game
        </Button>
      )}
      <Collapsible.Root>
        <Collapsible.DefaultTrigger>More controls</Collapsible.DefaultTrigger>
        <Collapsible.DefaultPanel>
          <Button
            className="mobile-action-btn w-full"
            size="lg"
            variant="secondary"
            onClick={() => fire({ type: "advancePhase" })}
          >
            <FastForward size={18} aria-hidden />
            Advance phase
          </Button>
        </Collapsible.DefaultPanel>
      </Collapsible.Root>
    </div>
  );
}

export function HostPlayerManager({
  seats,
  designatedHostId,
  selfId,
  onRename,
  onSetDesignatedHost,
}: {
  seats: { id: string; name: string; seat?: number }[];
  designatedHostId: string | null;
  selfId?: string | null;
  onRename: (playerId: string, name: string) => Promise<unknown>;
  onSetDesignatedHost: (playerId: string | null) => Promise<unknown>;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [savingRename, setSavingRename] = useState(false);

  const submitRename = async (playerId: string, currentName: string) => {
    const trimmed = draftName.trim();
    if (!trimmed || trimmed === currentName) {
      setEditingId(null);
      setDraftName("");
      return;
    }
    setSavingRename(true);
    try {
      await onRename(playerId, trimmed);
      setEditingId(null);
      setDraftName("");
    } catch {
      // keep open so host can fix duplicate/invalid name
    } finally {
      setSavingRename(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {seats.map((seat, index) => {
        const isDesignated = designatedHostId === seat.id;
        return (
          <div key={seat.id} className="touch-row flex items-center justify-between gap-2 rounded-xl bg-kumo-tint px-2.5 py-1.5 text-sm">
            {editingId === seat.id ? (
              <form
                className="flex min-w-0 flex-1 items-center gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitRename(seat.id, seat.name);
                }}
              >
                <input
                  type="text"
                  className="rename-input"
                  value={draftName}
                  maxLength={20}
                  autoFocus
                  disabled={savingRename}
                  aria-label={`New name for ${seat.name}`}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setEditingId(null);
                      setDraftName("");
                    }
                  }}
                />
                <Button
                  type="submit"
                  className="mobile-icon-btn"
                  size="sm"
                  variant="primary"
                  loading={savingRename}
                  aria-label="Save name"
                >
                  <Check size={16} />
                </Button>
                <Button
                  type="button"
                  className="mobile-icon-btn"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setEditingId(null);
                    setDraftName("");
                  }}
                  aria-label="Cancel rename"
                >
                  <X size={16} />
                </Button>
              </form>
            ) : (
              <>
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className="truncate font-medium" style={{ color: seatColor(seat.seat ?? index).fg }}>
                    {seat.name}
                    {selfId === seat.id ? " (you)" : ""}
                  </span>
                  {isDesignated && (
                    <Badge variant="info">
                      <Crown size={12} weight="fill" aria-hidden />
                      Host
                    </Badge>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    className={`mobile-icon-btn ${isDesignated ? "host-crown-active" : ""}`}
                    size="sm"
                    variant={isDesignated ? "primary" : "secondary"}
                    aria-pressed={isDesignated}
                    aria-label={isDesignated ? `Remove ${seat.name} as mobile host` : `Make ${seat.name} mobile host`}
                    title={isDesignated ? "Remove mobile host" : "Make mobile host"}
                    onClick={() => void onSetDesignatedHost(isDesignated ? null : seat.id).catch(() => undefined)}
                  >
                    <Crown size={16} weight={isDesignated ? "fill" : "regular"} />
                  </Button>
                  <Button
                    className="mobile-icon-btn"
                    size="sm"
                    variant="secondary"
                    aria-label={`Rename ${seat.name}`}
                    onClick={() => {
                      setEditingId(seat.id);
                      setDraftName(seat.name);
                    }}
                  >
                    <PencilSimple size={16} />
                  </Button>
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

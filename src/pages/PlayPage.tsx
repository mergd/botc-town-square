import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle, Crosshair, Eye, EyeSlash, FastForward, X } from "@phosphor-icons/react";
import { Badge, Button, Collapsible, LayerCard, Select, Text } from "@fldr/ui";
import { ReadyButton } from "@/components/ReadyButton";
import { ReadyStatus } from "@/components/ReadyStatus";
import { RoleToken } from "@/components/RoleToken";
import { ScriptList, ScriptSheet } from "@/components/ScriptSheet";
import { SlayerAnnouncement } from "@/components/SlayerAnnouncement";
import { TownSquare } from "@/components/TownSquare";
import { sendAction } from "@/lib/api";
import { seatColor } from "@/lib/playerColor";
import { clearPlayer, loadPlayer } from "@/lib/session";
import { useCompletedRound } from "@/lib/useCompletedRound";
import { useCountdown } from "@/lib/useCountdown";
import { formatMs, useRoom } from "@/lib/useRoom";
import type { PlayerView } from "@/engine/types";

export default function PlayPage() {
  const { code: raw = "" } = useParams();
  const code = raw.toUpperCase();
  const [session, setSession] = useState(() => loadPlayer(code));
  const [hidden, setHidden] = useState(false);
  const [picks, setPicks] = useState<string[]>([]);
  const [tab, setTab] = useState<"table" | "journal" | "script">("table");
  const [error, setError] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  useEffect(() => {
    setSession(loadPlayer(code));
  }, [code]);

  const token = session?.token ?? null;
  const { lobby, view, error: roomError, applyPayload } = useRoom(
    code,
    { playerToken: token ?? undefined },
    Boolean(token),
  );
  const playerView = view && "you" in view ? (view as PlayerView) : null;
  const remainingMs = useCountdown(playerView?.timer);

  const act = async (action: Parameters<typeof sendAction>[2]) => {
    if (!token) return;
    try {
      const payload = await sendAction(code, { playerToken: token }, action);
      applyPayload(payload);
      setPicks([]);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  };

  const prompt = playerView?.you.nightPrompt;
  const chooseCount = prompt?.chooseCount ?? 1;
  const completedRound = useCompletedRound(playerView?.nightRound ?? null);

  // Keyed to this exact prompt, so a pending tap never carries over to the next one.
  const promptKey = prompt ? `${playerView?.nightNumber}:${playerView?.nightRound}:${prompt.kind}` : null;
  const tapped = promptKey !== null && pendingKey === promptKey;
  const seats =
    playerView?.seats.map((seat) =>
      tapped && seat.id === playerView.you.playerId ? { ...seat, ready: true } : seat,
    ) ?? [];

  // Clear stale picks whenever the night prompt changes
  useEffect(() => {
    setPicks([]);
  }, [promptKey]);

  // Reset per-game local UI state when returning to lobby or starting a fresh game
  useEffect(() => {
    setPicks([]);
    setError(null);
    setPendingKey(null);
    setHidden(false);
    setTab("table");
  }, [playerView?.startedAt, lobby?.phase === "lobby"]);

  const confirmNight = async (action: Parameters<typeof sendAction>[2]) => {
    setPendingKey(promptKey);
    await act(action);
    setPendingKey(null);
  };

  const livingTargets = useMemo(
    () => playerView?.seats.filter((s) => !(prompt?.forbiddenIds ?? []).includes(s.id)) ?? [],
    [playerView, prompt],
  );

  const myLobbySeat = useMemo(
    () => (session ? lobby?.seats.find((s) => s.id === session.playerId) ?? null : null),
    [lobby, session],
  );

  const displayName = playerView?.you.name ?? myLobbySeat?.name ?? session?.name ?? "Player";
  const kickedOrInvalid =
    Boolean(roomError) &&
    (roomError === "Unknown player" || roomError === "Not authorized" || roomError === "Room not found");

  if (!token) {
    return (
      <main className="page-shell grid min-h-dvh place-items-center text-center">
        <div className="flex flex-col items-center gap-3">
          <p>Join this room first from the home screen or the invite link.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link to={`/join/${code}`}>
              <Button variant="primary">Join {code}</Button>
            </Link>
            <Link to="/">
              <Button variant="secondary">Home</Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (kickedOrInvalid) {
    return (
      <main className="page-shell grid min-h-dvh place-items-center text-center">
        <div className="flex flex-col items-center gap-3">
          <p className="text-kumo-danger">
            {roomError === "Room not found"
              ? "This room no longer exists."
              : "You are no longer seated in this room."}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {roomError !== "Room not found" && (
              <Link
                to={`/join/${code}`}
                onClick={() => clearPlayer(code)}
              >
                <Button variant="primary">Rejoin {code}</Button>
              </Link>
            )}
            <Link to="/">
              <Button variant="secondary">Home</Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const cardRole =
    playerView?.phase === "gameover" && playerView.you.actualRole
      ? playerView.you.actualRole
      : playerView?.you.believedRole;
  const cardRoleName =
    playerView?.phase === "gameover" && playerView.you.actualRoleName
      ? playerView.you.actualRoleName
      : playerView?.you.believedRoleName;

  const mySeatIndex =
    playerView?.seats.find((s) => s.id === playerView.you.playerId)?.seat ??
    myLobbySeat?.seat ??
    null;

  return (
    <main className="page-shell page-shell-narrow flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-3 py-1">
        <div className="min-w-0">
          <Text variant="secondary">{code}</Text>
          <div
            className="truncate font-semibold"
            style={mySeatIndex !== null ? { color: seatColor(mySeatIndex).fg } : undefined}
          >
            {displayName}
          </div>
        </div>
        {playerView && playerView.timer.kind !== "none" && (
          <div className="phone-timer">
            <span>{playerView.timer.kind}</span>
            <strong>{formatMs(remainingMs)}</strong>
          </div>
        )}
      </header>

      {(!playerView || playerView.phase === "lobby") && (
        <div className="py-2">
          <LayerCard>
            <LayerCard.Secondary>Lobby</LayerCard.Secondary>
            <LayerCard.Primary>
              <p className="text-sm text-kumo-subtle">Waiting for the host to start. Stay on this screen.</p>
              <div className="mt-2 flex flex-col gap-1">
                {lobby?.seats.map((seat, index) => (
                  <div key={seat.id} className="lobby-row">
                    <span style={{ color: seatColor(seat.seat ?? index).fg }}>
                      {seat.name}
                      {seat.id === session?.playerId ? " (you)" : ""}
                    </span>
                    {!seat.connected && <span className="text-xs text-kumo-subtle">Away</span>}
                  </div>
                ))}
              </div>
              <ScriptSheet />
            </LayerCard.Primary>
          </LayerCard>
        </div>
      )}

      {playerView && playerView.phase !== "lobby" && cardRole && (
        <>
          <SlayerAnnouncement shot={playerView.lastSlayerShot} seats={playerView.seats} />
          <button
            type="button"
            className="role-card"
            aria-pressed={!hidden}
            onClick={() => setHidden((v) => !v)}
          >
            <div className="role-card-head">
              {hidden ? (
                <span className="role-token role-token-lg text-kumo-subtle" aria-hidden>
                  <EyeSlash size={24} />
                </span>
              ) : (
                <RoleToken role={cardRole} size="lg" />
              )}
              <div className="min-w-0 flex-1">
                <div className="role-card-eyebrow">Your role</div>
                <div className="role-card-name truncate">{hidden ? "Hidden" : cardRoleName}</div>
                {(!playerView.you.alive || (!hidden && playerView.you.masterName)) && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {!playerView.you.alive && (
                      <Badge variant="neutral">
                        {playerView.you.ghostVoteAvailable ? "Ghost vote" : "Dead"}
                      </Badge>
                    )}
                    {!hidden && playerView.you.masterName && (
                      <Badge variant="info">Master: {playerView.you.masterName}</Badge>
                    )}
                  </div>
                )}
              </div>
              <span className="role-card-toggle">
                {hidden ? <Eye size={16} aria-hidden /> : <EyeSlash size={16} aria-hidden />}
                {hidden ? "Show" : "Hide"}
              </span>
            </div>
            {!hidden && (
              <div className="role-card-body">
                <p className="text-kumo-subtle">{playerView.you.believedAbility}</p>
                {playerView.you.teammates.length > 0 && (
                  <p className="mt-1 text-sm">
                    Evil: {playerView.you.teammates.map((t) => t.name).join(", ")}
                  </p>
                )}
                {playerView.you.bluffs.length > 0 && (
                  <p className="mt-1 text-sm">Bluffs: {playerView.you.bluffs.join(", ")}</p>
                )}
                {playerView.phase === "gameover" && playerView.you.isDrunk && (
                  <p className="mt-1 text-sm">
                    You were the Drunk (thought you were {playerView.you.believedRoleName}).
                  </p>
                )}
              </div>
            )}
          </button>

          <div className="tab-row" role="tablist">
            {(["table", "journal", "script"] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={tab === key ? "tab is-active" : "tab"}
                onClick={() => setTab(key)}
              >
                {key === "table" ? "Town" : key === "journal" ? "Journal" : "Script"}
              </button>
            ))}
          </div>

          {tab === "table" && (
            <div className="py-2">
              {playerView.phase === "night" && (
                <ReadyStatus seats={seats} round={playerView.nightRound} showNames={false} />
              )}
              <TownSquare seats={seats} highlightId={playerView.currentNomination?.nomineeId} />
              {playerView.onBlock && !playerView.currentNomination && playerView.phase !== "gameover" && (
                <p className="phase-note">
                  On the block: {playerView.onBlock.name} ({playerView.onBlock.votes} votes)
                </p>
              )}
              {(playerView.phase === "dawn" ? playerView.dawnMessage : playerView.executionMessage) &&
                playerView.phase !== "night" && (
                  <p className="phase-note">
                    {playerView.phase === "dawn" ? playerView.dawnMessage : playerView.executionMessage}
                  </p>
                )}
              {playerView.phase === "gameover" && (
                <div className="mt-2 flex flex-col gap-1">
                  {playerView.seats.map((seat, index) => (
                    <div key={seat.id} className="flex items-center justify-between gap-2 rounded-xl bg-kumo-tint px-2.5 py-1.5 text-sm">
                      <span className="truncate" style={{ color: seatColor(seat.seat ?? index).fg }}>
                        {seat.name}
                        {!seat.alive ? " †" : ""}
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        {seat.revealedRole && <RoleToken role={seat.revealedRole} size="sm" />}
                        {seat.revealedRoleName}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "journal" && (
            <div className="flex flex-col gap-2 py-2">
              {[...playerView.you.journal].reverse().map((entry) => (
                <div key={entry.id} className="journal-entry">
                  {entry.text}
                </div>
              ))}
            </div>
          )}

          {tab === "script" && (
            <div className="py-2">
              <ScriptList />
            </div>
          )}

          <div className="phone-dock mt-auto flex flex-col gap-2">
            {playerView.phase === "night" && prompt && !playerView.you.alive && prompt.kind === "sleep" && (
              <LayerCard>
                <LayerCard.Secondary>Night {playerView.nightNumber}</LayerCard.Secondary>
                <LayerCard.Primary>
                  <p className="text-sm text-kumo-subtle">
                    You are a ghost — no check-in needed. Waiting for the living to finish the night.
                  </p>
                </LayerCard.Primary>
              </LayerCard>
            )}

            {playerView.phase === "night" && prompt && (playerView.you.alive || prompt.kind !== "sleep") && (
              <NightPanel
                prompt={prompt}
                picks={picks}
                targets={livingTargets}
                seats={seats}
                completedRound={completedRound}
                ready={seats.some((seat) => seat.id === playerView.you.playerId && seat.ready)}
                chooseCount={chooseCount}
                believedRole={playerView.you.believedRole}
                hidden={hidden}
                onPick={(id) =>
                  setPicks((current) =>
                    current.includes(id)
                      ? current.filter((x) => x !== id)
                      : [...current, id].slice(-chooseCount),
                  )
                }
                onConfirm={() => {
                  if (prompt.kind === "choose") void confirmNight({ type: "nightChoose", targetIds: picks });
                  else if (prompt.kind === "sleep") void confirmNight({ type: "nightReady" });
                  else void confirmNight({ type: "nightConfirm" });
                }}
              />
            )}

            {playerView.phase === "dawn" && (
              <div className="ready-done" role="status">
                <CheckCircle size={24} weight="fill" aria-hidden />
                Night complete, look up
              </div>
            )}

            {playerView.you.canUseSlayer && (
              <SlayerPanel
                seats={playerView.seats}
                onShoot={(targetId) => void act({ type: "slayerShot", targetId })}
              />
            )}

            {playerView.you.canNominate && (
              <TargetSelect
                label="Nominate"
                seats={playerView.seats.filter((s) => !s.beenNominatedToday)}
                onPick={(targetId) => void act({ type: "nominate", targetId })}
              />
            )}

            {playerView.you.canSkipPhase && (
              <Button
                variant={playerView.you.hasSkippedPhase ? "secondary" : "outline"}
                size="lg"
                onClick={() => void act({ type: "skipPhase" })}
              >
                <FastForward size={18} aria-hidden />
                {playerView.you.hasSkippedPhase
                  ? `Waiting to skip (${playerView.skipCount}/${playerView.skipThreshold}) · Tap to undo`
                  : playerView.phase === "discussion"
                    ? `Skip discussion (${playerView.skipCount}/${playerView.skipThreshold})`
                    : `Skip to night (${playerView.skipCount}/${playerView.skipThreshold})`}
              </Button>
            )}

            {playerView.phase === "voting" && playerView.currentNomination && (
              <div className="flex flex-col gap-2">
                <div className="text-center text-sm">
                  <strong>{playerView.currentNomination.nominatorName}</strong> nominates{" "}
                  <strong>{playerView.currentNomination.nomineeName}</strong> ·{" "}
                  {playerView.currentNomination.yesCount} yes (need {playerView.voteThreshold})
                </div>
                {playerView.you.hasVoted ? (
                  <div className="ready-done" role="status">
                    <CheckCircle size={20} weight="fill" aria-hidden />
                    You voted {playerView.you.myVote ? "Yes" : "No"}
                  </div>
                ) : (
                  <>
                    {playerView.you.canVote && !playerView.you.canVoteYes && playerView.you.masterName && (
                      <p className="text-center text-xs text-kumo-subtle">
                        Butler: wait for {playerView.you.masterName} to vote Yes before you can vote Yes.
                      </p>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="primary"
                        size="lg"
                        disabled={!playerView.you.canVoteYes}
                        onClick={() => void act({ type: "vote", yes: true })}
                      >
                        Vote yes
                      </Button>
                      <Button
                        size="lg"
                        disabled={!playerView.you.canVote}
                        onClick={() => void act({ type: "vote", yes: false })}
                      >
                        Vote no
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}

            {playerView.phase === "gameover" && (
              <p className="text-center">
                {playerView.winner === "good" ? "Good wins" : "Evil wins"}. {playerView.winReason}
              </p>
            )}
            {(error || roomError) && <p className="text-kumo-danger">{error ?? roomError}</p>}
          </div>
        </>
      )}
    </main>
  );
}

function NightPanel({
  prompt,
  picks,
  targets,
  seats,
  completedRound,
  ready,
  chooseCount,
  believedRole,
  hidden,
  onPick,
  onConfirm,
}: {
  prompt: NonNullable<PlayerView["you"]["nightPrompt"]>;
  picks: string[];
  targets: PlayerView["seats"];
  seats: PlayerView["seats"];
  completedRound: number | null;
  ready: boolean;
  chooseCount: number;
  believedRole: PlayerView["you"]["believedRole"];
  hidden: boolean;
  onPick: (id: string) => void;
  onConfirm: () => void;
}) {
  const showBody =
    !prompt.infoLines ||
    prompt.infoLines.length === 0 ||
    prompt.body.trim() !== prompt.infoLines.join(" ").trim();
  const maskToken = hidden || prompt.kind === "sleep";

  return (
    <LayerCard>
      <LayerCard.Secondary>{prompt.title}</LayerCard.Secondary>
      <LayerCard.Primary>
        <div className="mb-2 flex items-start gap-2.5">
          {maskToken ? (
            <span className="role-token role-token-sm text-kumo-subtle" aria-hidden>
              <EyeSlash size={16} />
            </span>
          ) : (
            <RoleToken role={believedRole} size="sm" />
          )}
          <div className="min-w-0 flex-1">
            {showBody && <p className="text-sm text-kumo-subtle">{prompt.body}</p>}
            {prompt.infoLines?.map((line) => (
              <p key={line} className="font-medium">
                {line}
              </p>
            ))}
          </div>
        </div>
        {prompt.evilInfo && (
          <div className="mb-2 text-sm">
            {prompt.evilInfo.demonName && <p>Demon: {prompt.evilInfo.demonName}</p>}
            {prompt.evilInfo.minionNames && <p>Minions: {prompt.evilInfo.minionNames.join(", ") || "none"}</p>}
            {prompt.evilInfo.bluffs && <p>Bluffs: {prompt.evilInfo.bluffs.join(", ")}</p>}
          </div>
        )}
        {prompt.grimoire && (
          <Collapsible.Root className="mb-2" defaultOpen>
            <Collapsible.DefaultTrigger>Grimoire</Collapsible.DefaultTrigger>
            <Collapsible.DefaultPanel>
              <div className="max-h-40 overflow-auto text-sm">
                {prompt.grimoire.map((seat) => (
                  <div key={seat.playerId} className="flex items-center gap-2 py-1">
                    <RoleToken role={seat.role} size="sm" />
                    <span className="truncate">
                      {seat.name}
                      {!seat.alive ? " †" : ""}: {seat.roleName}
                      {seat.isDrunk ? ` (saw ${seat.believedRoleName})` : ""}
                      {seat.poisoned ? " · Poisoned" : ""}
                      {seat.isRedHerring ? " · Red Herring" : ""}
                    </span>
                  </div>
                ))}
              </div>
            </Collapsible.DefaultPanel>
          </Collapsible.Root>
        )}
        {!ready && prompt.kind === "choose" && chooseCount === 1 && (
          <Select
            className="w-full"
            size="lg"
            label="Choose a player"
            placeholder="Select a player"
            value={picks[0] ?? null}
            renderValue={(id) => targets.find((seat) => seat.id === id)?.name ?? "Choose a player"}
            onValueChange={(value) => {
              if (typeof value === "string" && picks[0] !== value) onPick(value);
            }}
          >
            {targets.map((seat) => (
              <Select.Option key={seat.id} value={seat.id}>
                {seat.name}
              </Select.Option>
            ))}
          </Select>
        )}
        {!ready && prompt.kind === "choose" && chooseCount !== 1 && (
          <div className="mb-2 grid grid-cols-2 gap-2">
            {targets.map((seat) => (
              <Button
                key={seat.id}
                variant={picks.includes(seat.id) ? "primary" : "secondary"}
                onClick={() => onPick(seat.id)}
              >
                {seat.name}
              </Button>
            ))}
          </div>
        )}
        <ReadyButton
          kind={prompt.kind}
          ready={ready}
          completedRound={completedRound}
          waitingCount={seats.filter((seat) => seat.alive && !seat.ready).length}
          disabled={prompt.kind === "choose" && picks.length !== chooseCount}
          onConfirm={onConfirm}
        />
      </LayerCard.Primary>
    </LayerCard>
  );
}

function TargetSelect({
  label,
  seats,
  onPick,
  onCancel,
}: {
  label: string;
  seats: PlayerView["seats"];
  onPick: (id: string) => void;
  onCancel?: () => void;
}) {
  const [value, setValue] = useState<string | null>(null);

  useEffect(() => {
    if (value && !seats.some((s) => s.id === value)) {
      setValue(null);
    }
  }, [seats, value]);

  return (
    <div className="flex flex-col gap-2">
      <Select
        className="w-full"
        size="lg"
        label={label}
        placeholder="Choose a player"
        value={value}
        renderValue={(id) => seats.find((seat) => seat.id === id)?.name ?? "Choose a player"}
        onValueChange={(next) => {
          if (typeof next === "string") setValue(next);
        }}
      >
        {seats.map((seat) => (
          <Select.Option key={seat.id} value={seat.id}>
            {seat.name}
          </Select.Option>
        ))}
      </Select>
      <div className="flex gap-2">
        <Button
          className="flex-1"
          variant="primary"
          disabled={!value}
          onClick={() => value && onPick(value)}
        >
          Confirm {label.toLowerCase()}
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}

function SlayerPanel({
  seats,
  onShoot,
}: {
  seats: PlayerView["seats"];
  onShoot: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [targetId, setTargetId] = useState<string | null>(null);

  useEffect(() => {
    if (targetId && !seats.some((s) => s.id === targetId)) {
      setTargetId(null);
    }
  }, [seats, targetId]);

  if (!open) {
    return (
      <button
        type="button"
        className="slayer-trigger"
        onClick={() => setOpen(true)}
      >
        <Crosshair size={18} weight="bold" aria-hidden />
        <span>Claim Slayer &amp; shoot</span>
      </button>
    );
  }

  const chosen = seats.find((s) => s.id === targetId) ?? null;

  return (
    <div className="slayer-panel">
      <div className="slayer-panel-head">
        <RoleToken role="slayer" size="sm" />
        <div className="min-w-0 flex-1">
          <div className="slayer-panel-title">Public Slayer Claim</div>
          <div className="slayer-panel-sub">Once per game — everyone sees who you shoot.</div>
        </div>
        <button
          type="button"
          className="slayer-panel-close"
          aria-label="Cancel Slayer shot"
          onClick={() => {
            setOpen(false);
            setTargetId(null);
          }}
        >
          <X size={16} />
        </button>
      </div>

      <div className="slayer-target-grid">
        {seats.map((seat, index) => {
          const color = seatColor(seat.seat ?? index);
          const selected = seat.id === targetId;
          return (
            <button
              key={seat.id}
              type="button"
              className={`slayer-target-chip ${selected ? "is-selected" : ""} ${seat.alive ? "" : "is-dead"}`}
              style={
                selected
                  ? { borderColor: "#ef4444", backgroundColor: "rgba(239, 68, 68, 0.2)" }
                  : { borderColor: color.border, backgroundColor: color.bg }
              }
              onClick={() => setTargetId(selected ? null : seat.id)}
            >
              <span className="slayer-chip-dot" style={{ backgroundColor: color.fg }} />
              <span className="truncate" style={{ color: seat.alive ? color.fg : undefined }}>
                {seat.name}
                {!seat.alive ? " †" : ""}
              </span>
              {selected && <Crosshair size={15} weight="bold" className="ml-auto shrink-0 text-kumo-danger" aria-hidden />}
            </button>
          );
        })}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          className="slayer-fire-btn"
          disabled={!chosen}
          onClick={() => {
            if (!chosen) return;
            setOpen(false);
            setTargetId(null);
            onShoot(chosen.id);
          }}
        >
          <Crosshair size={18} weight="bold" aria-hidden />
          {chosen ? `Shoot ${chosen.name}` : "Tap a player to target"}
        </button>
        <Button
          variant="secondary"
          onClick={() => {
            setOpen(false);
            setTargetId(null);
          }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

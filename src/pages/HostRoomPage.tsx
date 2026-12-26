import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowCounterClockwise,
  Check,
  CornersIn,
  CornersOut,
  Crosshair,
  DotsSixVertical,
  PencilSimple,
  SpeakerHigh,
  SpeakerSlash,
  X,
} from "@phosphor-icons/react";
import { Badge, Button, ClipboardText, Collapsible, DropdownMenu, LayerCard, Select, Switch, Text } from "@fldr/ui";
import { EventLog } from "@/components/EventLog";
import { RoleToken } from "@/components/RoleToken";
import { ScriptSheet } from "@/components/ScriptSheet";
import { ReadyStatus } from "@/components/ReadyStatus";
import { SlayerAnnouncement } from "@/components/SlayerAnnouncement";
import { TownSquare } from "@/components/TownSquare";
import { fetchQr, sendAction, startRoom, updateLobby, type LobbySeat, type RoomPayload } from "@/lib/api";
import { loadSoundEnabled, saveSoundEnabled, unlockHostAudio } from "@/lib/hostAudio";
import { seatColor } from "@/lib/playerColor";
import { loadHost } from "@/lib/session";
import { useCountdown } from "@/lib/useCountdown";
import { useHostCues } from "@/lib/useHostCues";
import { formatMs, useRoom } from "@/lib/useRoom";
import { useSeatOrder } from "@/lib/useSeatOrder";
import type { HostView } from "@/engine/types";

const DISCUSSION_OPTIONS = [60, 90, 120, 180, 240, 300, 420, 600];
const VOTE_OPTIONS = [15, 30, 45, 60, 90, 120];
const NOMINATION_OPTIONS = [60, 90, 120, 180, 240, 300, 420, 600];

export default function HostRoomPage() {
  const { code: raw = "" } = useParams();
  const code = raw.toUpperCase();
  const [hostToken, setHostToken] = useState<string | null>(() => loadHost(code)?.hostToken ?? null);
  const [qr, setQr] = useState<string | null>(null);
  const [joinUrl, setJoinUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(() => loadSoundEnabled());
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    setHostToken(loadHost(code)?.hostToken ?? null);
    setSoundOn(loadSoundEnabled());
    const url = `${window.location.origin}/join/${code}`;
    setJoinUrl(url);
    void fetchQr(url).then((res) => setQr(res.dataUrl)).catch(() => undefined);
  }, [code]);

  useEffect(() => {
    const unlock = () => void unlockHostAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    const onFsChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
    } else {
      void document.exitFullscreen?.().catch(() => undefined);
    }
  };

  const { lobby, view, error: roomError, applyPayload: applyRoom, setLobby } = useRoom(
    code,
    { hostToken: hostToken ?? undefined },
    Boolean(hostToken),
  );
  const hostView = view && "hostControls" in view ? (view as HostView) : null;
  useHostCues(hostView, lobby?.phase, soundOn);
  const remainingMs = useCountdown(hostView?.timer);

  const applyPayload = (payload: RoomPayload) => {
    applyRoom(payload);
    setError(null);
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    saveSoundEnabled(next);
    void unlockHostAudio();
    if (!next) window.speechSynthesis?.cancel();
  };

  const fail = (err: unknown) => setError(err instanceof Error ? err.message : "Something went wrong");
  const { seats, move, reorder } = useSeatOrder(code, hostToken, lobby?.seats ?? [], applyPayload, fail);
  const canStart = seats.length >= 5 && seats.length <= 15;

  const patchLobby = async (patch: {
    settings?: Partial<NonNullable<typeof lobby>["settings"]>;
    kickId?: string;
    rename?: { playerId: string; name: string };
  }) => {
    if (!hostToken || !lobby) return;
    const previous = lobby;
    let nextLobby = lobby;
    if (patch.kickId) {
      nextLobby = { ...nextLobby, seats: nextLobby.seats.filter((seat) => seat.id !== patch.kickId) };
    }
    if (patch.rename) {
      const trimmed = patch.rename.name.trim().slice(0, 20);
      nextLobby = {
        ...nextLobby,
        seats: nextLobby.seats.map((seat) =>
          seat.id === patch.rename!.playerId ? { ...seat, name: trimmed } : seat,
        ),
      };
    }
    if (patch.settings) {
      nextLobby = { ...nextLobby, settings: { ...nextLobby.settings, ...patch.settings } };
    }
    setLobby(nextLobby);
    try {
      applyPayload(await updateLobby(code, hostToken, patch));
    } catch (err) {
      setLobby(previous);
      fail(err);
      throw err;
    }
  };

  if (!hostToken) {
    return (
      <main className="page-shell grid min-h-dvh place-items-center text-center">
        <div className="flex flex-col items-center gap-3">
          <p>This host screen needs the original host device.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link to={`/join/${code}`}>
              <Button variant="primary">Join as player</Button>
            </Link>
            <Link to="/">
              <Button variant="secondary">Home</Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell page-shell-host flex min-h-dvh flex-col gap-2 sm:gap-4">
      <header className="flex flex-wrap items-end justify-between gap-2 sm:gap-3">
        <div>
          <Text variant="secondary">Town Square</Text>
          <div className="flex items-center gap-2 sm:gap-3">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-4xl">{code}</h1>
            <Badge variant="info">{hostView ? phaseName(hostView) : (lobby?.phase ?? "lobby")}</Badge>
          </div>
        </div>
        <div className="flex items-end gap-2 sm:gap-3">
          {hostView && hostView.timer.kind !== "none" && (
            <div className="text-right">
              <div className="text-xs capitalize text-kumo-subtle sm:text-sm">{hostView.timer.kind}</div>
              <div className="timer-xl">{formatMs(remainingMs)}</div>
            </div>
          )}
          <Button
            variant="secondary"
            size="sm"
            aria-pressed={soundOn}
            onClick={toggleSound}
          >
            {soundOn ? <SpeakerHigh size={18} /> : <SpeakerSlash size={18} />}
            {soundOn ? "Sound on" : "Sound off"}
          </Button>
          {typeof document !== "undefined" && document.fullscreenEnabled && (
            <Button
              variant="secondary"
              size="sm"
              aria-pressed={fullscreen}
              onClick={toggleFullscreen}
            >
              {fullscreen ? <CornersIn size={18} /> : <CornersOut size={18} />}
              {fullscreen ? "Exit TV" : "TV fullscreen"}
            </Button>
          )}
        </div>
      </header>

      {!lobby && !roomError && (
        <div className="py-8 text-center text-kumo-subtle">Loading room…</div>
      )}

      {!lobby && roomError && (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-kumo-danger">{roomError}</p>
          <Link to="/">
            <Button variant="primary">Back to home</Button>
          </Link>
        </div>
      )}

      {lobby?.phase === "lobby" && (
        <div className="host-lobby-grid">
          <LayerCard>
            <LayerCard.Secondary>Join</LayerCard.Secondary>
            <LayerCard.Primary>
              {qr && <img src={qr} alt="Join QR code" className="qr-box" />}
              <ClipboardText text={code} />
              <div className="mt-2 break-all text-xs text-kumo-subtle sm:text-sm">{joinUrl}</div>
            </LayerCard.Primary>
          </LayerCard>
          <LayerCard>
            <LayerCard.Secondary>Seats · clockwise (drag to reorder)</LayerCard.Secondary>
            <LayerCard.Primary>
              <LobbySeatList
                seats={seats}
                onMove={move}
                onReorder={reorder}
                onRename={(playerId, name) => patchLobby({ rename: { playerId, name } })}
                onKick={(playerId) => void patchLobby({ kickId: playerId }).catch(() => undefined)}
              />
              <Collapsible.Root className="mt-4">
                <Collapsible.DefaultTrigger>Game settings</Collapsible.DefaultTrigger>
                <Collapsible.DefaultPanel>
                  <div className="grid gap-3">
                    <Select
                      className="w-full"
                      size="lg"
                      label="Discussion"
                      value={String(lobby?.settings.discussionSeconds ?? 180)}
                      renderValue={(value) => formatSeconds(Number(value))}
                      side="bottom"
                      collisionPadding={12}
                      onValueChange={(value) =>
                        value && void patchLobby({ settings: { discussionSeconds: Number(value) } }).catch(() => undefined)
                      }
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
                      value={String(lobby?.settings.nominationSeconds ?? 180)}
                      renderValue={(value) => formatSeconds(Number(value))}
                      side="bottom"
                      collisionPadding={12}
                      onValueChange={(value) =>
                        value && void patchLobby({ settings: { nominationSeconds: Number(value) } }).catch(() => undefined)
                      }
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
                      value={String(lobby?.settings.voteSeconds ?? 45)}
                      renderValue={(value) => formatSeconds(Number(value))}
                      side="bottom"
                      collisionPadding={12}
                      onValueChange={(value) =>
                        value && void patchLobby({ settings: { voteSeconds: Number(value) } }).catch(() => undefined)
                      }
                    >
                      {VOTE_OPTIONS.map((seconds) => (
                        <Select.Option key={seconds} value={String(seconds)}>
                          {formatSeconds(seconds)}
                        </Select.Option>
                      ))}
                    </Select>
                    <Switch
                      label="Teensyville"
                      checked={Boolean(lobby?.settings.teensyville)}
                      onCheckedChange={(checked) =>
                        void patchLobby({ settings: { teensyville: checked } }).catch(() => undefined)
                      }
                    />
                    <div className="flex flex-col gap-1">
                      <Switch
                        label="Skip Outsiders & related roles"
                        checked={Boolean(lobby?.settings.skipOutsiders)}
                        onCheckedChange={(checked) =>
                          void patchLobby({ settings: { skipOutsiders: checked } }).catch(() => undefined)
                        }
                      />
                      <p className="text-xs text-kumo-subtle">
                        Excludes Outsiders (Butler, Drunk, Recluse, Saint) plus Baron &amp; Librarian.
                      </p>
                    </div>
                  </div>
                </Collapsible.DefaultPanel>
              </Collapsible.Root>
              <ScriptSheet />
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <Button
                  className="w-full sm:w-auto"
                  variant="primary"
                  size="lg"
                  disabled={!canStart}
                  onClick={() =>
                    hostToken &&
                    void startRoom(code, hostToken)
                      .then(applyPayload)
                      .catch(fail)
                  }
                >
                  Start game
                </Button>
              </div>
              <p className="mt-2 text-sm text-kumo-subtle">Need 5 to 15 players. {seats.length} seated.</p>
            </LayerCard.Primary>
          </LayerCard>
        </div>
      )}

      {hostView && hostView.phase !== "lobby" && (
        <HostGame code={code} hostToken={hostToken} view={hostView} onPayload={applyPayload} onError={fail} />
      )}

      {(error || (lobby && roomError)) && <p className="text-kumo-danger">{error ?? roomError}</p>}
    </main>
  );
}

function LobbySeatList({
  seats,
  onMove,
  onReorder,
  onRename,
  onKick,
}: {
  seats: LobbySeat[];
  onMove: (id: string, dir: -1 | 1) => void;
  onReorder: (order: string[]) => void;
  onRename: (playerId: string, name: string) => Promise<void>;
  onKick: (playerId: string) => void;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOrder, setDragOrder] = useState<string[] | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [savingRename, setSavingRename] = useState(false);

  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragOrderRef = useRef<string[] | null>(null);
  const dragIdRef = useRef<string | null>(null);

  const visibleSeats = useMemo(() => {
    if (!dragOrder) return seats;
    const rank = new Map(dragOrder.map((id, i) => [id, i]));
    return [...seats].sort((a, b) => (rank.get(a.id) ?? seats.length) - (rank.get(b.id) ?? seats.length));
  }, [seats, dragOrder]);

  useEffect(() => {
    if (!dragId) return;

    const handlePointerMove = (event: PointerEvent) => {
      const activeId = dragIdRef.current;
      const currentOrder = dragOrderRef.current;
      if (!activeId || !currentOrder) return;

      const pointerY = event.clientY;
      const otherIds = currentOrder.filter((id) => id !== activeId);
      let insertIndex = otherIds.length;
      for (let i = 0; i < otherIds.length; i += 1) {
        const el = rowRefs.current.get(otherIds[i]!);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (pointerY < rect.top + rect.height / 2) {
          insertIndex = i;
          break;
        }
      }

      const nextOrder = [...otherIds];
      nextOrder.splice(insertIndex, 0, activeId);
      if (nextOrder.some((id, idx) => id !== currentOrder[idx])) {
        dragOrderRef.current = nextOrder;
        setDragOrder(nextOrder);
      }
    };

    const finishDrag = () => {
      const finalOrder = dragOrderRef.current;
      dragIdRef.current = null;
      dragOrderRef.current = null;
      setDragId(null);
      setDragOrder(null);
      if (finalOrder) onReorder(finalOrder);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
    };
  }, [dragId, onReorder]);

  const startDrag = (id: string, event: React.PointerEvent) => {
    if (editingId) return;
    event.preventDefault();
    const initialOrder = seats.map((s) => s.id);
    dragIdRef.current = id;
    dragOrderRef.current = initialOrder;
    setDragId(id);
    setDragOrder(initialOrder);
  };

  const beginEdit = (seat: LobbySeat) => {
    setEditingId(seat.id);
    setDraftName(seat.name);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraftName("");
  };

  const submitEdit = async (seat: LobbySeat) => {
    const trimmed = draftName.trim();
    if (!trimmed || trimmed === seat.name) {
      cancelEdit();
      return;
    }
    setSavingRename(true);
    try {
      await onRename(seat.id, trimmed);
      cancelEdit();
    } catch {
      // Keep editor open so host can correct duplicate/invalid name
    } finally {
      setSavingRename(false);
    }
  };

  return (
    <div className="host-seat-scroll flex flex-col gap-2">
      {visibleSeats.map((seat, index) => {
        const isEditing = editingId === seat.id;
        const isDragging = dragId === seat.id;
        return (
          <div
            key={seat.id}
            ref={(el) => {
              if (el) rowRefs.current.set(seat.id, el);
              else rowRefs.current.delete(seat.id);
            }}
            className={`touch-row seat-order-row flex items-center justify-between gap-2 rounded-xl bg-kumo-tint px-3 py-2 ${isDragging ? "is-dragging" : ""}`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                className="drag-handle"
                aria-label={`Drag to reorder ${seat.name}`}
                onPointerDown={(e) => startDrag(seat.id, e)}
              >
                <DotsSixVertical size={20} weight="bold" aria-hidden />
              </button>
              {isEditing ? (
                <form
                  className="flex min-w-0 flex-1 items-center gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitEdit(seat);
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
                      if (e.key === "Escape") cancelEdit();
                    }}
                  />
                  <Button type="submit" size="sm" variant="primary" loading={savingRename} aria-label="Save name">
                    <Check size={16} />
                  </Button>
                  <Button type="button" size="sm" variant="secondary" onClick={cancelEdit} aria-label="Cancel rename">
                    <X size={16} />
                  </Button>
                </form>
              ) : (
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="truncate font-medium"
                      style={{ color: seatColor(index).fg }}
                      onDoubleClick={() => beginEdit(seat)}
                    >
                      {seat.name}
                    </span>
                    {!seat.connected && <Badge variant="neutral">Away</Badge>}
                  </div>
                  <div className="text-xs text-kumo-subtle">Seat {index + 1}</div>
                </div>
              )}
            </div>
            {!isEditing && (
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`Rename ${seat.name}`}
                  onClick={() => beginEdit(seat)}
                >
                  <PencilSimple size={16} />
                </Button>
                <DropdownMenu>
                  <DropdownMenu.Trigger render={<Button size="sm" variant="secondary">Seat</Button>} />
                  <DropdownMenu.Content align="end" collisionPadding={16}>
                    <DropdownMenu.Item onClick={() => beginEdit(seat)}>Rename</DropdownMenu.Item>
                    <DropdownMenu.Item onClick={() => onMove(seat.id, -1)}>Move up</DropdownMenu.Item>
                    <DropdownMenu.Item onClick={() => onMove(seat.id, 1)}>Move down</DropdownMenu.Item>
                    <DropdownMenu.Item onClick={() => onKick(seat.id)}>Kick</DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu>
              </div>
            )}
          </div>
        );
      })}
      {visibleSeats.length === 0 && <p className="text-kumo-subtle">Waiting for players to join.</p>}
    </div>
  );
}

function HostGame({
  code,
  hostToken,
  view,
  onPayload,
  onError,
}: {
  code: string;
  hostToken: string;
  view: HostView;
  onPayload: (payload: RoomPayload) => void;
  onError: (error: unknown) => void;
}) {
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [savingRename, setSavingRename] = useState(false);

  useEffect(() => {
    setConfirmRestart(false);
  }, [view.phase, view.startedAt]);

  const phaseLabel = useMemo(() => {
    if (view.phase === "night") return `Night ${view.nightNumber}`;
    if (view.phase === "dawn") return `Dawn · Night ${view.nightNumber}`;
    if (view.phase === "gameover") return `${view.winner === "good" ? "Good" : "Evil"} wins`;
    if (view.phase === "execution") return `Day ${view.dayNumber} · Execution`;
    return `Day ${view.dayNumber}`;
  }, [view]);

  const act = (action: Parameters<typeof sendAction>[2]) =>
    sendAction(code, { hostToken }, action).then(onPayload).catch((err) => {
      onError(err);
      throw err;
    });

  const submitRename = async (playerId: string, currentName: string) => {
    const trimmed = draftName.trim();
    if (!trimmed || trimmed === currentName) {
      setEditingId(null);
      setDraftName("");
      return;
    }
    setSavingRename(true);
    try {
      await act({ type: "renamePlayer", playerId, name: trimmed });
      setEditingId(null);
      setDraftName("");
    } catch {
      // keep open so host can fix error
    } finally {
      setSavingRename(false);
    }
  };

  return (
    <div className="host-game-grid">
      <SlayerAnnouncement shot={view.lastSlayerShot} seats={view.seats} />
      <section className="rounded-3xl border border-kumo-line bg-kumo-base p-3 sm:p-4">
        <div className="mb-3 text-center">
          <div className="phase-banner">{phaseLabel}</div>
          {view.phase === "dawn" && view.dawnMessage && (
            <div className="mt-2 text-xl font-semibold sm:text-2xl">{view.dawnMessage}</div>
          )}
          {view.lastSlayerShot && view.phase !== "night" && (
            <div className={`slayer-banner ${view.lastSlayerShot.hit ? "is-hit" : "is-miss"}`}>
              <Crosshair size={16} weight="bold" aria-hidden />
              <span>
                <strong>{view.lastSlayerShot.shooterName}</strong> claimed Slayer on{" "}
                <strong>{view.lastSlayerShot.targetName}</strong> —{" "}
                {view.lastSlayerShot.hit ? `${view.lastSlayerShot.targetName} died!` : "nothing happened"}
              </span>
            </div>
          )}
          {view.currentNomination && (
            <div className="mt-2 text-xl font-semibold sm:text-2xl">
              {view.currentNomination.nominatorName} nominates {view.currentNomination.nomineeName}
              <div className="text-base text-kumo-subtle sm:text-lg">
                {view.currentNomination.yesCount} yes · {view.currentNomination.noCount} no · need {view.voteThreshold}
              </div>
            </div>
          )}
          {view.onBlock && !view.currentNomination && view.phase !== "gameover" && (
            <div className="mt-2 text-lg sm:text-xl">On the block: {view.onBlock.name} ({view.onBlock.votes})</div>
          )}
          {(view.phase === "discussion" || (view.phase === "nominations" && !view.currentNomination)) &&
            view.skipCount > 0 && (
              <div className="mt-1 text-sm text-kumo-subtle">
                {view.skipCount} / {view.skipThreshold} players ready to{" "}
                {view.phase === "discussion" ? "start nominations" : "end day"}
              </div>
            )}
          {view.executionMessage && view.phase !== "night" && view.phase !== "dawn" && (
            <div className="mt-2 text-xl font-semibold sm:text-2xl">{view.executionMessage}</div>
          )}
          {view.winReason && <div className="mt-2 text-lg text-kumo-subtle">{view.winReason}</div>}
        </div>
        {view.phase === "night" && <ReadyStatus seats={view.seats} round={view.nightRound} showNames={false} />}
        <TownSquare
          seats={view.seats}
          highlightId={view.currentNomination?.nomineeId ?? view.lastSlayerShot?.targetId}
        />
      </section>
      <aside className="flex flex-col gap-3">
        <LayerCard>
          <LayerCard.Secondary>Host controls</LayerCard.Secondary>
          <LayerCard.Primary>
            <div className="flex flex-col gap-2">
              {view.phase === "dawn" && (
                <Button variant="primary" onClick={() => void act({ type: "advancePhase" }).catch(() => undefined)}>
                  Start Day {view.dayNumber + 1}
                </Button>
              )}
              {view.phase === "discussion" && (
                <>
                  <Button onClick={() => void act({ type: view.timer.paused ? "resumeDiscussion" : "pauseDiscussion" }).catch(() => undefined)}>
                    {view.timer.paused ? "Resume" : "Pause"}
                  </Button>
                  <Button onClick={() => void act({ type: "addDiscussionMinute" }).catch(() => undefined)}>+1 min</Button>
                  <Button variant="primary" onClick={() => void act({ type: "openNominations" }).catch(() => undefined)}>
                    Open nominations
                  </Button>
                </>
              )}
              {view.phase === "voting" && (
                <Button variant="primary" onClick={() => void act({ type: "advancePhase" }).catch(() => undefined)}>
                  Finish vote now
                </Button>
              )}
              {view.phase === "execution" && (
                <Button variant="primary" onClick={() => void act({ type: "advancePhase" }).catch(() => undefined)}>
                  Start Night {view.nightNumber + 1}
                </Button>
              )}
              {(view.phase === "nominations" || view.phase === "discussion") && (
                <Button variant="primary" onClick={() => void act({ type: "endDay" }).catch(() => undefined)}>
                  End day
                </Button>
              )}
              {view.phase === "night" && (
                <Button variant="primary" onClick={() => void act({ type: "skipNightWait" }).catch(() => undefined)}>
                  Skip waiting players
                </Button>
              )}
              {view.phase === "gameover" ? (
                <>
                  <Button variant="primary" onClick={() => void act({ type: "restartGame" }).catch(() => undefined)}>
                    <ArrowCounterClockwise size={18} />
                    Redeal now
                  </Button>
                  <Button variant="secondary" onClick={() => void act({ type: "playAgain" }).catch(() => undefined)}>
                    Back to lobby
                  </Button>
                </>
              ) : confirmRestart ? (
                <div className="restart-confirm">
                  <div className="text-sm font-medium">Restart this game?</div>
                  <div className="flex flex-col gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void act({ type: "restartGame" }).catch(() => undefined)}
                    >
                      Redeal now (same seats)
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void act({ type: "playAgain" }).catch(() => undefined)}
                    >
                      Back to lobby
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setConfirmRestart(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="secondary" onClick={() => setConfirmRestart(true)}>
                  <ArrowCounterClockwise size={18} />
                  Restart game
                </Button>
              )}
              <Collapsible.Root>
                <Collapsible.DefaultTrigger>More controls</Collapsible.DefaultTrigger>
                <Collapsible.DefaultPanel>
                  <Button
                    className="w-full"
                    onClick={() => void act({ type: "advancePhase" }).catch(() => undefined)}
                  >
                    Advance phase
                  </Button>
                </Collapsible.DefaultPanel>
              </Collapsible.Root>
            </div>
          </LayerCard.Primary>
        </LayerCard>
        <LayerCard>
          <LayerCard.Secondary>Town log · {view.publicLog.length}</LayerCard.Secondary>
          <LayerCard.Primary>
            <EventLog entries={view.publicLog} />
          </LayerCard.Primary>
        </LayerCard>
        {view.nominationsToday.length > 0 && view.phase !== "night" && view.phase !== "gameover" && (
          <Collapsible.Root defaultOpen>
            <Collapsible.DefaultTrigger>Today's votes ({view.nominationsToday.length})</Collapsible.DefaultTrigger>
            <Collapsible.DefaultPanel>
              <div className="flex flex-col gap-1 text-sm">
                {view.nominationsToday.map((rec, i) => (
                  <div key={`${rec.nominatorName}-${rec.nomineeName}-${i}`} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      {rec.nominatorName} → {rec.nomineeName}
                    </span>
                    <span className="shrink-0 text-kumo-subtle">
                      {rec.tally}/{rec.threshold}
                      {rec.tied ? " (tied)" : rec.onBlock ? " (block)" : ""}
                    </span>
                  </div>
                ))}
              </div>
            </Collapsible.DefaultPanel>
          </Collapsible.Root>
        )}
        {view.grimoire && (
          <Collapsible.Root defaultOpen>
            <Collapsible.DefaultTrigger>Grimoire</Collapsible.DefaultTrigger>
            <Collapsible.DefaultPanel>
              <div className="flex flex-col gap-2">
                {view.grimoire.map((seat, index) => (
                  <div key={seat.playerId} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-medium" style={{ color: seatColor(seat.seat ?? index).fg }}>
                      {seat.name}
                      {!seat.alive ? " †" : ""}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <RoleToken role={seat.role} size="sm" />
                      <span>
                        {seat.roleName}
                        {seat.isDrunk ? ` (saw ${seat.believedRoleName})` : ""}
                        {seat.isRedHerring ? " · Red Herring" : ""}
                        {seat.poisoned ? " · Poisoned" : ""}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </Collapsible.DefaultPanel>
          </Collapsible.Root>
        )}
        <Collapsible.Root>
          <Collapsible.DefaultTrigger>Rename players</Collapsible.DefaultTrigger>
          <Collapsible.DefaultPanel>
            <div className="flex flex-col gap-2">
              {view.seats.map((seat, index) => (
                <div key={seat.id} className="flex items-center justify-between gap-2 text-sm">
                  {editingId === seat.id ? (
                    <form
                      className="flex min-w-0 flex-1 items-center gap-1"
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
                      <Button type="submit" size="sm" variant="primary" loading={savingRename} aria-label="Save name">
                        <Check size={14} />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingId(null);
                          setDraftName("");
                        }}
                        aria-label="Cancel rename"
                      >
                        <X size={14} />
                      </Button>
                    </form>
                  ) : (
                    <>
                      <span className="truncate font-medium" style={{ color: seatColor(seat.seat ?? index).fg }}>
                        {seat.name}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        aria-label={`Rename ${seat.name}`}
                        onClick={() => {
                          setEditingId(seat.id);
                          setDraftName(seat.name);
                        }}
                      >
                        <PencilSimple size={14} />
                      </Button>
                    </>
                  )}
                </div>
              ))}
            </div>
          </Collapsible.DefaultPanel>
        </Collapsible.Root>
        <ScriptSheet />
      </aside>
    </div>
  );
}

function phaseName(view: HostView) {
  switch (view.phase) {
    case "lobby":
      return "Lobby";
    case "night":
      return `Night ${view.nightNumber}`;
    case "dawn":
      return "Dawn";
    case "discussion":
      return `Day ${view.dayNumber}`;
    case "nominations":
      return "Nominations";
    case "voting":
      return "Voting";
    case "execution":
      return "Execution";
    case "gameover":
      return view.winner === "good" ? "Good wins" : "Evil wins";
    default: {
      const exhaustive: never = view.phase;
      return exhaustive;
    }
  }
}

function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = seconds / 60;
  return Number.isInteger(minutes) ? `${minutes} min` : `${seconds}s`;
}

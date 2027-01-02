import { votePosition } from "@/components/VoteHand";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useHotkeys } from "@tanstack/react-hotkeys";
import {
  ChatCircle,
  CheckCircle,
  Crosshair,
  Crown,
  Eye,
  EyeSlash,
  FastForward,
  Hand,
  Moon,
  Play,
  QrCode,
  Robot,
  SpeakerHigh,
  SpeakerSlash,
  X,
  XCircle,
} from "@phosphor-icons/react";
import { Badge, Button, Collapsible, LayerCard, Select, Text } from "@fldr/ui";
import { GameOverBanner } from "@/components/GameOverBanner";
import { formatTypingLine, JournalFeed } from "@/components/JournalFeed";
import { HostGameControls, HostPlayerManager, HostSettingsForm, LobbyNameForm } from "@/components/HostControls";
import { LobbySeatList } from "@/components/LobbySeatList";
import { isDevMode } from "@/lib/devMode";
import { NightCountdown } from "@/components/NightCountdown";
import { PhaseDial } from "@/components/PhaseDial";
import { GameTimer } from "@/components/GameTimer";
import { RoleCard } from "@/components/RoleCard";
import { RoleToken } from "@/components/RoleToken";
import { RoomQrModal } from "@/components/RoomQrModal";
import { ScriptList, ScriptSheet } from "@/components/ScriptSheet";
import { StandingsBoard } from "@/components/StandingsBoard";
import { ActionToast } from "@/components/ActionToast";
import { DawnBanner } from "@/components/DawnBanner";
import { DealRevealModal } from "@/components/DealRevealModal";
import { TownBoard } from "@/components/TownBoard";
import { SpectatorBoard } from "@/components/SpectatorBoard";
import { VoteBreakdown } from "@/components/VoteBreakdown";
import { sendAction, startRoom, updateLobby } from "@/lib/api";
import { designatedHostAfterRemoval } from "@/lib/designatedHost";
import { ColoredText } from "@/components/ColoredText";
import { loadSoundEnabled, playClocktowerChime, saveSoundEnabled, unlockHostAudio } from "@/lib/hostAudio";
import { seatColor } from "@/lib/playerColor";
import { clearPlayer, loadPlayer } from "@/lib/session";
import { useCoarsePointer, useIsDesktop } from "@/lib/useCoarsePointer";
import { useCountdown } from "@/lib/useCountdown";
import { createDraftQueue } from "@/lib/draftQueue";
import { useRoom } from "@/lib/useRoom";
import { useSeatOrder } from "@/lib/useSeatOrder";
import { isLegalNightTarget } from "@/engine/helpers";
import { ROLES } from "@/engine/roles";
import { getScript } from "@/engine/scripts";
import type { GrimoireSeat, PlayerView, SpectatorView } from "@/engine/types";

export default function PlayPage() {
  const { code: raw = "" } = useParams();
  const code = raw.toUpperCase();
  const coarse = useCoarsePointer();
  const isDesktop = useIsDesktop();
  const tapWord = coarse ? "Tap" : "Click";
  const [session, setSession] = useState(() => loadPlayer(code));
  const [hidden, setHidden] = useState(true);
  const [showGrimoire, setShowGrimoire] = useState(true);
  const [pending, setPending] = useState<{ key: string; ids: string[] } | null>(null);
  const [tab, setTab] = useState<"table" | "journal" | "script" | "host">("table");
  const [gameOverView, setGameOverView] = useState<"results" | "table" | "journal">("results");
  const [showQr, setShowQr] = useState(false);
  const [seenDealAt, setSeenDealAt] = useState<number | null>(null);
  const [soundOn, setSoundOn] = useState(() => loadSoundEnabled());
  const [error, setError] = useState<string | null>(null);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    saveSoundEnabled(next);
    if (next) void unlockHostAudio();
  };

  useEffect(() => {
    setSession(loadPlayer(code));
  }, [code]);

  const token = session?.token ?? null;
  const { lobby, view, error: roomError, applyPayload, setLobby } = useRoom(
    code,
    { playerToken: token ?? undefined },
    Boolean(token),
  );
  const playerView = view && "you" in view ? (view as PlayerView) : null;
  const spectatorView = view && "spectator" in view ? (view as SpectatorView) : null;
  const remainingMs = useCountdown(playerView?.timer ?? spectatorView?.timer);

  const isDesignatedHost = Boolean(session && lobby?.designatedHostId === session.playerId);
  const playerAuth = useMemo(() => (token ? { playerToken: token } : null), [token]);

  const fail = (err: unknown) => setError(err instanceof Error ? err.message : "Action failed");

  const act = async (action: Parameters<typeof sendAction>[2]) => {
    if (!token) return;
    try {
      const payload = await sendAction(code, { playerToken: token }, action);
      applyPayload(payload);
      setError(null);
    } catch (err) {
      fail(err);
      throw err;
    }
  };

  const { seats: lobbySeats, move: moveLobbySeat, reorder: reorderLobbySeats } = useSeatOrder(
    code,
    isDesignatedHost ? playerAuth : null,
    lobby?.seats ?? [],
    (payload) => {
      applyPayload(payload);
      setError(null);
    },
    fail,
  );
  const canStart = lobbySeats.length >= 5 && lobbySeats.length <= 15;

  const patchLobby = async (patch: {
    name?: string | null;
    settings?: Partial<NonNullable<typeof lobby>["settings"]>;
    kickId?: string;
    rename?: { playerId: string; name: string };
    designatedHostId?: string | null;
    addBots?: number;
    clearBots?: boolean;
  }) => {
    if (!playerAuth || !lobby) return;
    const previous = lobby;
    let nextLobby = lobby;
    if ("name" in patch) {
      const trimmed = (patch.name ?? "").trim().slice(0, 32);
      nextLobby = { ...nextLobby, name: trimmed || null };
    }
    if (patch.kickId) {
      const seats = nextLobby.seats.filter((seat) => seat.id !== patch.kickId);
      nextLobby = {
        ...nextLobby,
        seats,
        designatedHostId: designatedHostAfterRemoval(seats, nextLobby.designatedHostId, patch.kickId),
      };
    }
    if ("designatedHostId" in patch) {
      nextLobby = { ...nextLobby, designatedHostId: patch.designatedHostId ?? null };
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
      applyPayload(await updateLobby(code, playerAuth, patch));
      setError(null);
    } catch (err) {
      setLobby(previous);
      fail(err);
      throw err;
    }
  };

  const prompt = playerView?.you.nightPrompt;
  const dayPrePickPrompt = playerView?.you.dayPrePickPrompt ?? null;
  const chooseCount = prompt?.chooseCount ?? 1;
  const seats = playerView?.seats ?? [];

  // Keep newer taps visible while an earlier save is echoed over the socket.
  const draftKey = `${code}:${playerView?.you.playerId}:${playerView?.startedAt}:${playerView?.nightNumber}:${playerView?.phase}`;
  const queue = useMemo(() => createDraftQueue(), [draftKey]);
  useEffect(() => () => queue.clear(), [queue]);
  const saving = pending?.key === draftKey;
  const picks = saving ? pending.ids : playerView?.you.nightDraft ?? [];

  // Reset per-game local UI state when returning to lobby or starting a fresh game
  useEffect(() => {
    setError(null);
    setHidden(true);
    setShowGrimoire(true);
    setTab("table");
    setGameOverView("results");
  }, [playerView?.startedAt, lobby?.phase === "lobby"]);

  // Play win SFX and switch to results when a game finishes
  const prevPhaseRef = useRef<string | null>(null);
  useEffect(() => {
    const phase = playerView?.phase ?? null;
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = phase;
    if (phase === "gameover" && prev && prev !== "gameover") {
      setGameOverView("results");
      playClocktowerChime(playerView?.winner === "good" ? "winGood" : "winEvil");
    }
  }, [playerView?.phase, playerView?.winner]);

  // Leave host tab if host role is handed off
  useEffect(() => {
    if (!isDesignatedHost && tab === "host") {
      setTab("table");
    }
  }, [isDesignatedHost, tab]);

  const saveDraft = (type: "nightChoose" | "nightPrePick", ids: string[]) => {
    const draft = { key: draftKey, ids };
    setPending(draft);
    queue.push(async () => {
      try {
        await act({ type, targetIds: ids });
      } catch {
        // act reports the error. Fall back to the last confirmed draft.
      } finally {
        setPending((current) => current === draft ? null : current);
      }
    });
  };
  const saveNightDraft = (ids: string[]) => saveDraft("nightChoose", ids);
  const saveDayPrePick = (ids: string[]) => saveDraft("nightPrePick", ids);

  const activeGrimoire =
    playerView?.phase !== "gameover"
      ? (prompt?.grimoire ?? playerView?.you.spyGrimoire?.seats ?? null)
      : null;
  const grimoireNight = prompt?.grimoire ? playerView?.nightNumber : playerView?.you.spyGrimoire?.night;
  const visibleGrimoire = activeGrimoire && showGrimoire ? activeGrimoire : null;

  const livingTargets = useMemo(() => {
    if (!playerView || !prompt) return [];
    return playerView.seats.filter((seat) => isLegalNightTarget(prompt, playerView.you.playerId, seat));
  }, [playerView, prompt]);

  const prePickTargets = useMemo(() => {
    if (!playerView || !dayPrePickPrompt) return [];
    return playerView.seats.filter((seat) => isLegalNightTarget(dayPrePickPrompt, playerView.you.playerId, seat));
  }, [playerView, dayPrePickPrompt]);

  const canTapNightSeats = Boolean(
    playerView?.phase === "night" && prompt?.kind === "choose" && livingTargets.length > 0,
  );
  const selectableNightSeatIds = useMemo(
    () => new Set(livingTargets.map((s) => s.id)),
    [livingTargets],
  );

  const handleTapNightSeat = (seatId: string) => {
    if (!canTapNightSeats) return;
    if (chooseCount === 1) {
      saveNightDraft(picks[0] === seatId ? [] : [seatId]);
      return;
    }
    if (picks.includes(seatId)) {
      saveNightDraft(picks.filter((id) => id !== seatId));
      return;
    }
    const next = picks.length >= chooseCount ? [...picks.slice(1), seatId] : [...picks, seatId];
    saveNightDraft(next);
  };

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
              <Button className="mobile-action-btn" variant="primary" size="lg">Join {code}</Button>
            </Link>
            <Link to="/">
              <Button className="mobile-action-btn" variant="secondary" size="lg">Home</Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (spectatorView) {
    return (
      <main
        className={`page-shell ${isDesktop ? "page-shell-play" : "page-shell-narrow"} flex min-h-dvh flex-col`}
        data-phase={spectatorView.phase}
      >
        <SpectatorBoard
          code={code}
          lobby={lobby}
          view={spectatorView}
          remainingMs={remainingMs}
          isDesktop={isDesktop}
          tab={tab === "host" ? "journal" : tab}
          onTab={(next) => setTab(next)}
        />
        {roomError && <p className="text-kumo-danger">{roomError}</p>}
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
                <Button className="mobile-action-btn" variant="primary" size="lg">Rejoin {code}</Button>
              </Link>
            )}
            <Link to="/">
              <Button className="mobile-action-btn" variant="secondary" size="lg">Home</Button>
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

  const nomination = playerView?.currentNomination ?? null;
  const vote = votePosition(nomination, remainingMs);
  const myTurn = nomination?.turns?.find((turn) => turn.playerId === playerView?.you.playerId);
  const myTime = myTurn ? Math.max(0, myTurn.endsAt - (vote?.now ?? Infinity)) : null;

  const inGame = Boolean(playerView && playerView.phase !== "lobby" && cardRole);
  const tabs = isDesktop
    ? isDesignatedHost
      ? (["journal", "script", "host"] as const)
      : (["journal", "script"] as const)
    : isDesignatedHost
      ? (["table", "journal", "script", "host"] as const)
      : (["table", "journal", "script"] as const);
  const activeTab = isDesktop && tab === "table" ? "journal" : tab;
  const activeNomination = playerView?.currentNomination ?? null;
  const activeExile = playerView?.currentExile ?? null;
  const myVoteTurn = activeNomination?.turns?.find((t) => t.playerId === playerView?.you.playerId);

  const chatEntries = useMemo(
    () => (playerView?.you.journal ?? []).filter((e) => !e.private && /^[^:]{1,24}: /.test(e.text)),
    [playerView?.you.journal],
  );
  const otherTypingNames = useMemo(
    () => (playerView?.typingNames ?? []).filter((n) => n !== playerView?.you.name),
    [playerView?.typingNames, playerView?.you.name],
  );
  const [lastSeenChatCount, setLastSeenChatCount] = useState(0);
  const [chatToast, setChatToast] = useState<{ id: string; text: string } | null>(null);
  const prevChatCountRef = useRef<number | null>(null);

  useEffect(() => {
    if (isDesktop || activeTab === "journal") {
      setLastSeenChatCount(chatEntries.length);
      setChatToast(null);
    }
  }, [isDesktop, activeTab, chatEntries.length]);

  useEffect(() => {
    const count = chatEntries.length;
    if (prevChatCountRef.current === null) {
      prevChatCountRef.current = count;
      setLastSeenChatCount(count);
      return;
    }
    if (count > prevChatCountRef.current) {
      const latest = chatEntries[count - 1];
      const myPrefix = playerView?.you.name ? `${playerView.you.name}: ` : null;
      if (!isDesktop && activeTab !== "journal" && latest && (!myPrefix || !latest.text.startsWith(myPrefix))) {
        setChatToast({ id: latest.id, text: latest.text });
      }
    } else if (count < prevChatCountRef.current) {
      setLastSeenChatCount(count);
    }
    prevChatCountRef.current = count;
  }, [chatEntries, isDesktop, activeTab, playerView?.you.name]);

  useEffect(() => {
    if (!chatToast) return;
    const t = window.setTimeout(() => setChatToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [chatToast]);

  const unreadChatCount =
    !isDesktop && activeTab !== "journal" ? Math.max(0, chatEntries.length - lastSeenChatCount) : 0;
  const latestChat = chatEntries[chatEntries.length - 1] ?? null;

  useHotkeys(
    [
      {
        hotkey: "R",
        callback: () => setHidden((h) => !h),
        options: { enabled: inGame },
      },
      {
        hotkey: "Y",
        callback: () => {
          if (activeExile && playerView?.you.canExileVoteYes) {
            void act({ type: "exileVote", yes: true }).catch(() => undefined);
          } else if (activeNomination && !playerView?.you.hasVoted && playerView?.you.canVoteYes) {
            void act({ type: "vote", yes: true, nomineeId: activeNomination.nomineeId }).catch(() => undefined);
          }
        },
        options: { enabled: inGame && Boolean(activeNomination || activeExile) },
      },
      {
        hotkey: "N",
        callback: () => {
          if (activeExile && playerView?.you.canExileVote) {
            void act({ type: "exileVote", yes: false }).catch(() => undefined);
          } else if (activeNomination && !playerView?.you.hasVoted && playerView?.you.canVote) {
            void act({ type: "vote", yes: false, nomineeId: activeNomination.nomineeId }).catch(() => undefined);
          }
        },
        options: { enabled: inGame && Boolean(activeNomination || activeExile) },
      },
      {
        hotkey: "E",
        callback: () => {
          if (activeNomination && myVoteTurn && !myVoteTurn.extended && !playerView?.you.hasVoted) {
            void act({ type: "extendVoteTurn", nomineeId: activeNomination.nomineeId }).catch(() => undefined);
          }
        },
        options: { enabled: inGame && Boolean(activeNomination && myVoteTurn && !myVoteTurn.extended) },
      },
      {
        hotkey: "S",
        callback: () => {
          if (playerView?.you.canSkipPhase) {
            void act({ type: "skipPhase" }).catch(() => undefined);
          }
        },
        options: { enabled: inGame && Boolean(playerView?.you.canSkipPhase) },
      },
      {
        hotkey: "M",
        callback: () => toggleSound(),
      },
      {
        hotkey: "Q",
        callback: () => setShowQr((v) => !v),
      },
      {
        hotkey: "C",
        callback: () => {
          setTab("journal");
          window.requestAnimationFrame(() => {
            document.querySelector<HTMLInputElement>(".journal-chat-input")?.focus();
          });
        },
        options: { enabled: inGame },
      },
      {
        hotkey: "1",
        callback: () => setTab("journal"),
        options: { enabled: inGame },
      },
      {
        hotkey: "2",
        callback: () => setTab("script"),
        options: { enabled: inGame },
      },
      {
        hotkey: "3",
        callback: () => {
          if (isDesignatedHost) setTab("host");
        },
        options: { enabled: inGame && isDesignatedHost },
      },
      {
        hotkey: "Escape",
        callback: () => {
          if (showQr) setShowQr(false);
          else if (!hidden) setHidden(true);
        },
        options: { enabled: showQr || !hidden },
      },
    ],
    { ignoreInputs: true },
  );

  return (
    <main
      className={`page-shell ${isDesktop && inGame ? "page-shell-play" : "page-shell-narrow"} ${!isDesktop && inGame ? "play-mobile-locked" : ""} flex min-h-dvh flex-col`}
      data-phase={playerView?.phase ?? "lobby"}
    >
      <header className="flex items-center justify-between gap-2 py-0.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="room-code-pill"
              title="Show QR code to invite friends"
              aria-label={`Show QR code for room ${code}`}
              onClick={() => setShowQr(true)}
            >
              <QrCode size={12} weight="bold" aria-hidden />
              <span>{code}</span>
            </button>
            <span
              className="truncate text-sm font-semibold"
              style={mySeatIndex !== null ? { color: seatColor(mySeatIndex).fg } : undefined}
            >
              {displayName}
            </span>
            {lobby?.name && (
              <span className="truncate text-xs text-kumo-subtle">· {lobby.name}</span>
            )}
            {isDesignatedHost && (
              <Badge variant="info">
                <Crown size={11} weight="fill" aria-hidden />
                Host
              </Badge>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {playerView && playerView.timer.kind !== "none" && (
            <GameTimer
              kind={playerView.timer.kind}
              remainingMs={remainingMs}
              paused={playerView.timer.paused}
              variant="hud"
            />
          )}
          <Button
            className="mobile-icon-btn"
            variant="ghost"
            size="sm"
            aria-label={soundOn ? "Mute sound" : "Unmute sound"}
            aria-pressed={!soundOn}
            title={soundOn ? "Mute sound" : "Unmute sound"}
            onClick={toggleSound}
          >
            {soundOn ? <SpeakerHigh size={17} aria-hidden /> : <SpeakerSlash size={17} aria-hidden />}
          </Button>
        </div>
      </header>
      {showQr && <RoomQrModal code={code} lobbyName={lobby?.name} onClose={() => setShowQr(false)} />}

      {(!playerView || playerView.phase === "lobby") && (
        <div className="flex flex-col gap-3 py-2">
          <LayerCard>
            <LayerCard.Secondary>{isDesignatedHost ? "Lobby · Host controls" : "Lobby"}</LayerCard.Secondary>
            <LayerCard.Primary>
              {isDesignatedHost && lobby ? (
                <>
                  <p className="mb-2 text-sm text-kumo-subtle">
                    You have host controls. Reorder seats, adjust settings, and start when ready.
                  </p>
                  <div className="mb-3">
                    <LobbyNameForm
                      value={lobby.name}
                      onSave={(name) => patchLobby({ name }).then(() => undefined, () => undefined)}
                    />
                  </div>
                  <LobbySeatList
                    seats={lobbySeats}
                    designatedHostId={lobby.designatedHostId ?? null}
                    selfId={session?.playerId}
                    onMove={moveLobbySeat}
                    onReorder={reorderLobbySeats}
                    onRename={(playerId, name) => patchLobby({ rename: { playerId, name } })}
                    onKick={(playerId) => void patchLobby({ kickId: playerId }).catch(() => undefined)}
                    onSetDesignatedHost={(playerId) =>
                      void patchLobby({ designatedHostId: playerId }).catch(() => undefined)
                    }
                  />
                  {isDevMode() && (
<div className="mt-3 flex flex-wrap gap-2">
                    {lobbySeats.length < 7 && (
                      <Button
                        type="button"
                        className="mobile-action-btn"
                        variant="secondary"
                        size="sm"
                        onClick={() => void patchLobby({ addBots: 7 - lobbySeats.length }).catch(() => undefined)}
                      >
                        <Robot size={16} weight="bold" aria-hidden />
                        Fill to 7 with bots
                      </Button>
                    )}
                    <Button
                      type="button"
                      className="mobile-action-btn"
                      variant="secondary"
                      size="sm"
                      disabled={lobbySeats.length >= 15}
                      onClick={() => void patchLobby({ addBots: 1 }).catch(() => undefined)}
                    >
                      <Robot size={16} weight="bold" aria-hidden />
                      +1 Bot
                    </Button>
                    {lobbySeats.some((s) => s.isBot) && (
                      <Button
                        type="button"
                        className="mobile-action-btn"
                        variant="outline"
                        size="sm"
                        onClick={() => void patchLobby({ clearBots: true }).catch(() => undefined)}
                      >
                        Clear bots
                      </Button>
                    )}
                  </div>
)}
                  <Collapsible.Root className="mt-3">
                    <Collapsible.DefaultTrigger>Game settings</Collapsible.DefaultTrigger>
                    <Collapsible.DefaultPanel>
                      <HostSettingsForm
                        settings={lobby.settings}
                        onChange={(settings) => void patchLobby({ settings }).catch(() => undefined)}
                      />
                    </Collapsible.DefaultPanel>
                  </Collapsible.Root>
                  <ScriptSheet scriptId={lobby.settings.scriptId} />
                  <div className="mt-4">
                    <Button
                      className="mobile-cta-btn w-full"
                      variant="primary"
                      size="lg"
                      disabled={!canStart}
                      onClick={() =>
                        playerAuth &&
                        void startRoom(code, playerAuth)
                          .then((payload) => {
                            applyPayload(payload);
                            setError(null);
                          })
                          .catch(fail)
                      }
                    >
                      <Play size={20} weight="fill" aria-hidden />
                      Start game
                    </Button>
                    <p className="mt-2 text-center text-xs text-kumo-subtle">
                      Need 5 to 15 players. {lobbySeats.length} seated.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm text-kumo-subtle">Waiting for the host to start. Stay on this screen.</p>
                  <div className="mt-2 flex flex-col gap-1">
                    {lobby?.seats.map((seat, index) => (
                      <div key={seat.id} className="lobby-row">
                        <span className="flex items-center gap-1.5" style={{ color: seatColor(seat.seat ?? index).fg }}>
                          {seat.name}
                          {seat.id === session?.playerId ? " (you)" : ""}
                          {lobby.designatedHostId === seat.id && (
                            <Badge variant="info">
                              <Crown size={11} weight="fill" aria-hidden />
                              Host
                            </Badge>
                          )}
                        </span>
                        {!seat.connected && <span className="text-xs text-kumo-subtle">Away</span>}
                      </div>
                    ))}
                  </div>
                  <ScriptSheet scriptId={lobby?.settings.scriptId} />
                </>
              )}
              {(error || roomError) && <p className="mt-2 text-kumo-danger">{error ?? roomError}</p>}
            </LayerCard.Primary>
          </LayerCard>
          {session && (
            <StandingsBoard
              standings={lobby?.standings ?? []}
              selfId={session.playerId}
              selfName={displayName}
            />
          )}
        </div>
      )}

      {playerView && playerView.phase !== "lobby" && cardRole && (() => {
        if (playerView.phase === "gameover") {
          return (
            <section className="play-gameover-screen">
              <div className="play-gameover-tabs" role="tablist">
                {(["results", "table", "journal"] as const).map((viewKey) => (
                  <button
                    key={viewKey}
                    type="button"
                    role="tab"
                    aria-selected={gameOverView === viewKey}
                    className={gameOverView === viewKey ? "tab is-active" : "tab"}
                    onClick={() => setGameOverView(viewKey)}
                  >
                    {viewKey === "results" ? "Results" : viewKey === "table" ? "Final table" : "Journal"}
                  </button>
                ))}
              </div>

              {gameOverView === "results" && (
                <GameOverBanner
                  winner={playerView.winner}
                  winReason={playerView.winReason}
                  seats={playerView.seats}
                  you={playerView.you}
                  standings={lobby?.standings}
                  wide={isDesktop}
                  newGameVoteCount={playerView.newGameVoteCount}
                  newGameVoteThreshold={playerView.newGameVoteThreshold}
                  hasVotedNewGame={playerView.you.hasVotedNewGame}
                  onVoteNewGame={
                    playerView.you.canVoteNewGame
                      ? () => void act({ type: "voteNewGame" }).catch(() => undefined)
                      : undefined
                  }
                  onRestart={
                    isDesignatedHost
                      ? () => void act({ type: "restartGame" }).catch(() => undefined)
                      : undefined
                  }
                  onLobby={
                    isDesignatedHost
                      ? () => void act({ type: "playAgain" }).catch(() => undefined)
                      : undefined
                  }
                />
              )}

              {gameOverView === "table" && (
                <div className="play-gameover-subview">
                  <TownBoard seats={seats} selfId={playerView.you.playerId} />
                </div>
              )}

              {gameOverView === "journal" && (
                <div className="play-gameover-subview">
                  <JournalFeed
                    entries={playerView.you.journal}
                    seats={playerView.seats}
                    emptyLabel="No journal entries."
                  />
                </div>
              )}

              {(error || roomError) && <p className="text-center text-kumo-danger">{error ?? roomError}</p>}
            </section>
          );
        }

        const roleCardEl = (
          <RoleCard
            role={cardRole}
            roleName={cardRoleName ?? ""}
            ability={playerView.you.believedAbility}
            hidden={hidden}
            onToggleHidden={() => setHidden((v) => !v)}
            alive={playerView.you.alive}
            ghostVoteAvailable={playerView.you.ghostVoteAvailable}
            masterName={playerView.you.masterName}
            grandchildName={playerView.you.grandchildName}
            twinName={playerView.you.twinName}
            teammates={playerView.you.teammates}
            bluffs={playerView.you.bluffs}
            seats={playerView.seats}
          />
        );

        const tableEl = (
          <div className={isDesktop ? "py-1" : "py-2"}>
            {playerView.phase === "night" && (
              <NightCountdown remainingMs={remainingMs} totalSeconds={playerView.settings.nightSeconds ?? 20} />
            )}
            {activeGrimoire && (
              <div className="grimoire-bar">
                <span className="grimoire-bar-label">
                  Grimoire{grimoireNight ? ` · Night ${grimoireNight}` : ""}
                </span>
                <button
                  type="button"
                  className="grimoire-bar-toggle"
                  onClick={() => setShowGrimoire((v) => !v)}
                >
                  {visibleGrimoire ? (
                    <>
                      <Eye size={14} aria-hidden /> Shown on table
                    </>
                  ) : (
                    <>
                      <EyeSlash size={14} aria-hidden /> Hidden
                    </>
                  )}
                </button>
              </div>
            )}
            <TownBoard
              headerLeft={
                <PhaseDial
                  phase={playerView.phase}
                  nightNumber={playerView.nightNumber}
                  dayNumber={playerView.dayNumber}
                  size="sm"
                  cycleId={playerView.startedAt}
                />
              }
              seats={seats}
              vote={vote}
              highlightId={playerView.currentNomination?.nomineeId}
              grimoire={visibleGrimoire}
              selfId={playerView.you.playerId}
              selectedIds={canTapNightSeats ? picks : undefined}
              selectableIds={canTapNightSeats ? selectableNightSeatIds : undefined}
              onSelectSeat={canTapNightSeats ? handleTapNightSeat : undefined}
            />
            {visibleGrimoire && <GrimoireNotes seats={visibleGrimoire} />}
            {playerView.onBlock && !playerView.currentNomination && (
              <p className="phase-note">
                On the block: <ColoredText text={playerView.onBlock.name} seats={playerView.seats} /> ({playerView.onBlock.votes} votes)
              </p>
            )}
            {(playerView.phase === "dawn" ? playerView.dawnMessage : playerView.executionMessage) &&
              playerView.phase !== "night" && (
                <p className="phase-note">
                  <ColoredText
                    text={(playerView.phase === "dawn" ? playerView.dawnMessage : playerView.executionMessage) ?? ""}
                    seats={playerView.seats}
                  />
                </p>
              )}
          </div>
        );

        const tabsEl = (
          <>
            <div
              className="tab-row"
              style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
              role="tablist"
            >
              {tabs.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === key}
                  className={activeTab === key ? "tab is-active" : "tab"}
                  onClick={() => setTab(key)}
                >
                  {key === "host" && <Crown size={14} weight="fill" aria-hidden />}
                  <span>
                    {key === "table"
                      ? "Town"
                      : key === "journal"
                        ? "Journal"
                        : key === "script"
                          ? "Script"
                          : "Host"}
                  </span>
                  {key === "journal" && !isDesktop && unreadChatCount > 0 && (
                    <span className="tab-unread-badge" aria-label={`${unreadChatCount} unread messages`}>
                      {unreadChatCount > 9 ? "9+" : unreadChatCount}
                    </span>
                  )}
                  {key === "journal" && !isDesktop && unreadChatCount === 0 && activeTab !== "journal" && otherTypingNames.length > 0 && (
                    <span className="tab-typing-dot" aria-label="Someone is typing" />
                  )}
                </button>
              ))}
            </div>

            {!isDesktop && (
              <div hidden={activeTab !== "table"} aria-hidden={activeTab !== "table"}>
                {tableEl}
                {(otherTypingNames.length > 0 || latestChat) && (
                  <button
                    type="button"
                    className="mobile-chat-strip"
                    onClick={() => setTab("journal")}
                  >
                    <ChatCircle size={14} className="mobile-chat-strip-icon" aria-hidden />
                    <span className="mobile-chat-strip-text">
                      {otherTypingNames.length > 0 ? formatTypingLine(otherTypingNames) : latestChat?.text}
                    </span>
                    {unreadChatCount > 0 && (
                      <span className="tab-unread-badge">{unreadChatCount > 9 ? "9+" : unreadChatCount}</span>
                    )}
                  </button>
                )}
              </div>
            )}

            {!isDesktop && activeTab !== "journal" && chatToast && (
              <button
                type="button"
                key={chatToast.id}
                className="mobile-chat-toast"
                onClick={() => {
                  setChatToast(null);
                  setTab("journal");
                }}
              >
                <ChatCircle size={15} className="mobile-chat-toast-icon" aria-hidden />
                <span className="mobile-chat-toast-text">{chatToast.text}</span>
              </button>
            )}

            {activeTab === "journal" && (
              <div className="py-2">
                <JournalFeed
                  entries={playerView.you.journal}
                  seats={playerView.seats}
                  roleNames={(() => {
                    const s = getScript(playerView.settings.scriptId);
                    return [...s.townsfolk, ...s.outsiders, ...s.minions, ...s.demons].map((id) => ROLES[id].name);
                  })()}
                  hidden={hidden}
                  onReveal={() => setHidden(false)}
                  onSendChat={(text) => act({ type: "sendChat", text }).then(() => undefined)}
                  typingNames={(playerView.typingNames ?? []).filter((n) => n !== playerView.you.name)}
                  onTypingChange={(typing) => void act({ type: "setTyping", typing }).catch(() => undefined)}
                />
              </div>
            )}

            {activeTab === "script" && (
              <div className="py-2">
                <ScriptList scriptId={playerView.settings.scriptId ?? lobby?.settings.scriptId} />
              </div>
            )}

            {activeTab === "host" && isDesignatedHost && (
              <div className="flex flex-col gap-3 py-2">
                <LayerCard>
                  <LayerCard.Secondary>Host controls</LayerCard.Secondary>
                  <LayerCard.Primary>
                    <HostGameControls view={playerView} onAction={act} />
                  </LayerCard.Primary>
                </LayerCard>
                <Collapsible.Root>
                  <Collapsible.DefaultTrigger>Players &amp; hand off host</Collapsible.DefaultTrigger>
                  <Collapsible.DefaultPanel>
                    <p className="mb-2 text-xs text-kumo-subtle">
                      Rename players or {tapWord.toLowerCase()} the crown to transfer host controls to someone else.
                    </p>
                    <HostPlayerManager
                      seats={playerView.seats}
                      designatedHostId={lobby?.designatedHostId ?? null}
                      selfId={session?.playerId}
                      onRename={(playerId, name) => act({ type: "renamePlayer", playerId, name })}
                      onSetDesignatedHost={(playerId) => patchLobby({ designatedHostId: playerId })}
                    />
                  </Collapsible.DefaultPanel>
                </Collapsible.Root>
              </div>
            )}
          </>
        );

        const lastNightEntries =
          playerView.phase === "dawn"
            ? playerView.you.journal.filter(
                (entry) => entry.private && entry.night === playerView.nightNumber && entry.phase !== "dawn",
              )
            : [];

        const actionsEl = (
          <>
            {playerView.phase === "night" && prompt && (
              <NightPanel
                saving={saving}
                prompt={prompt}
                picks={picks}
                targets={livingTargets}
                chooseCount={chooseCount}
                believedRole={playerView.you.believedRole}
                hidden={hidden}
                tapWord={tapWord}
                onViewTable={!isDesktop && activeTab !== "table" ? () => setTab("table") : undefined}
                onSavePicks={saveNightDraft}
              />
            )}

            {playerView.phase === "dawn" && (
              <>
                <DawnBanner nightNumber={playerView.nightNumber} cycleId={playerView.startedAt} />
                {lastNightEntries.length > 0 && (
                  <div className="dawn-night-results">
                    <div className="dawn-night-results-head">Night {playerView.nightNumber} result</div>
                    {lastNightEntries.map((entry) => (
                      <p key={entry.id} className="text-sm font-medium">
                        <ColoredText text={entry.text} seats={playerView.seats} />
                      </p>
                    ))}
                  </div>
                )}
              </>
            )}

            {playerView.you.canNominate && (
              <NominatePanel
                seats={playerView.seats.filter(
                  (s) =>
                    !s.beenNominatedToday &&
                    !s.isTraveller &&
                    (s.alive || Boolean(getScript(playerView.settings.scriptId).allowDeadNominations)),
                )}
                onNominate={(targetId) => void act({ type: "nominate", targetId }).catch(() => undefined)}
              />
            )}

            {playerView.you.canCallExile && (
              <ExilePanel
                seats={playerView.seats.filter((s) => s.alive && s.isTraveller)}
                onExile={(targetId) => void act({ type: "callExile", targetId }).catch(() => undefined)}
              />
            )}

            {playerView.you.canUseGunslinger && (
              <GunslingerPanel
                seats={playerView.seats.filter((s) => playerView.you.gunslingerTargets.some((t) => t.id === s.id))}
                onShoot={(targetId) => void act({ type: "gunslingerShot", targetId }).catch(() => undefined)}
              />
            )}

            {playerView.you.canSkipPhase && (
              <Button
                className="mobile-action-btn w-full"
                variant={playerView.you.hasSkippedPhase ? "secondary" : "outline"}
                size="lg"
                onClick={() => void act({ type: "skipPhase" }).catch(() => undefined)}
              >
                <FastForward size={20} weight="bold" aria-hidden />
                {playerView.you.hasSkippedPhase
                  ? `Waiting to skip (${playerView.skipCount}/${playerView.skipThreshold}) · ${tapWord} to undo`
                  : playerView.phase === "discussion"
                    ? `Skip discussion (${playerView.skipCount}/${playerView.skipThreshold})`
                    : `Skip to night (${playerView.skipCount}/${playerView.skipThreshold})`}
              </Button>
            )}

            {(playerView.you.canUseSlayer || (dayPrePickPrompt && !playerView.currentExile)) && (
              <div
                className={
                  playerView.you.canUseSlayer && dayPrePickPrompt && !playerView.currentExile
                    ? "dock-secondary-row"
                    : "flex flex-col gap-1.5"
                }
              >
                {playerView.you.canUseSlayer && (
                  <SlayerPanel
                    seats={playerView.seats.filter((seat) => seat.alive)}
                    onShoot={(targetId) => void act({ type: "slayerShot", targetId }).catch(() => undefined)}
                  />
                )}
                {dayPrePickPrompt && !playerView.currentExile && (
                  <DayPrePickPanel
                    saving={saving}
                    prompt={dayPrePickPrompt}
                    picks={picks}
                    targets={prePickTargets}
                    hidden={hidden}
                    onSavePicks={saveDayPrePick}
                  />
                )}
              </div>
            )}

            {playerView.currentExile && (
              <div className="flex flex-col gap-2.5">
                <div className="vote-summary-line">
                  <strong>{playerView.currentExile.callerName}</strong> calls to exile{" "}
                  <strong>{playerView.currentExile.travellerName}</strong>
                  <span aria-hidden> · </span>
                  {playerView.currentExile.yesCount} yes · need {playerView.currentExile.threshold}
                </div>
                {playerView.you.hasExileVoted ? (
                  <div className="ready-done" role="status">
                    <CheckCircle size={22} weight="fill" aria-hidden />
                    You voted {playerView.you.myExileVote ? "Yes" : "No"} to exile
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      className="vote-btn vote-btn-yes"
                      disabled={!playerView.you.canExileVoteYes}
                      onClick={() => void act({ type: "exileVote", yes: true }).catch(() => undefined)}
                    >
                      <CheckCircle size={22} weight="bold" aria-hidden />
                      <span>Exile Yes</span>
                    </button>
                    <button
                      type="button"
                      className="vote-btn vote-btn-no"
                      disabled={!playerView.you.canExileVote}
                      onClick={() => void act({ type: "exileVote", yes: false }).catch(() => undefined)}
                    >
                      <XCircle size={22} weight="bold" aria-hidden />
                      <span>Exile No</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {playerView.phase === "voting" && playerView.currentNomination && !playerView.currentExile && (
              <div className="flex flex-col gap-2.5">
                <div className="vote-summary-line">
                  <strong>{playerView.currentNomination.nominatorName}</strong> nominates{" "}
                  <strong>{playerView.currentNomination.nomineeName}</strong>
                  <span aria-hidden> · </span>
                  <VoteBreakdown
                    nomination={playerView.currentNomination}
                    voteThreshold={playerView.voteThreshold}
                    seats={playerView.seats}
                    selfId={playerView.you.playerId}
                  />
                </div>
                {playerView.you.hasVoted ? (
                  <div className="ready-done" role="status">
                    <CheckCircle size={22} weight="fill" aria-hidden />
                    {playerView.you.myVote ? "Yes" : "No"} locked
                  </div>
                ) : !playerView.you.canVote ? (
                  <p className="vote-turn-status">No ghost vote remaining</p>
                ) : myTime === 0 ? (
                  <p className="vote-turn-status">Your turn has passed · No</p>
                ) : (
                  <>
                    {myTime !== null && (
                      <div className="vote-turn-bar">
                        <p className="vote-turn-status">
                          {Math.ceil(myTime / 1000)}s to lock · No if hand passes
                        </p>
                        {myTurn && !myTurn.extended && myTime > 0 && nomination && (
                          <button
                            type="button"
                            className="vote-turn-extend"
                            onClick={() =>
                              void act({ type: "extendVoteTurn", nomineeId: nomination.nomineeId }).catch(() => undefined)
                            }
                          >
                            +5s
                          </button>
                        )}
                      </div>
                    )}
                    {playerView.you.canVote && !playerView.you.canVoteYes && playerView.you.masterName && (
                      <p className="text-center text-xs text-kumo-subtle">
                        Butler: wait for {playerView.you.masterName} to vote Yes before you can vote Yes.
                      </p>
                    )}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        className="vote-btn vote-btn-yes"
                        disabled={!playerView.you.canVoteYes}
                        onClick={() => void act({ type: "vote", yes: true, nomineeId: nomination?.nomineeId }).catch(() => undefined)}
                      >
                        <CheckCircle size={22} weight="bold" aria-hidden />
                        <span>Lock Yes</span>
                      </button>
                      <button
                        type="button"
                        className="vote-btn vote-btn-no"
                        disabled={!playerView.you.canVote}
                        onClick={() => void act({ type: "vote", yes: false, nomineeId: nomination?.nomineeId }).catch(() => undefined)}
                      >
                        <XCircle size={22} weight="bold" aria-hidden />
                        <span>Lock No</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {(error || roomError) && <p className="text-kumo-danger">{error ?? roomError}</p>}
          </>
        );

        const dealStorageKey =
          playerView.startedAt ? `town-square-deal:${code}:${playerView.startedAt}` : null;
        const alreadySeenDeal =
          !dealStorageKey ||
          seenDealAt === playerView.startedAt ||
          (typeof window !== "undefined" && sessionStorage.getItem(dealStorageKey) === "1");
        const showDealReveal =
          Boolean(playerView.startedAt) &&
          playerView.phase === "night" &&
          playerView.nightNumber === 1 &&
          !alreadySeenDeal;

        const dismissDeal = () => {
          if (playerView.startedAt) setSeenDealAt(playerView.startedAt);
          if (dealStorageKey) {
            try {
              sessionStorage.setItem(dealStorageKey, "1");
            } catch {
              // ignore storage errors
            }
          }
        };

        return (
          <>
            {showDealReveal && (
              <DealRevealModal
                scriptName={getScript(playerView.settings.scriptId).name}
                role={playerView.you.believedRole}
                roleName={playerView.you.believedRoleName}
                roleType={playerView.you.believedType}
                ability={playerView.you.believedAbility}
                onDone={dismissDeal}
              />
            )}
            <ActionToast announcement={playerView.lastAnnouncement} seats={playerView.seats} />
            {isDesktop ? (
              <div className="play-desktop-grid">
                <section className="play-stage-col play-stage-card">{tableEl}</section>
                <aside className="play-rail-col">
                  {roleCardEl}
                  <div className="play-actions-inline">{actionsEl}</div>
                  <div className="play-rail-tabs">{tabsEl}</div>
                </aside>
              </div>
            ) : (
              <>
                {roleCardEl}
                <div className="play-mobile-tabs">{tabsEl}</div>
                <div className="phone-dock flex flex-col gap-1.5">{actionsEl}</div>
              </>
            )}
          </>
        );
      })()}
    </main>
  );
}

function PlayerSelect({
  seats,
  value,
  placeholder = "Choose a player…",
  label,
  onChange,
}: {
  seats: PlayerView["seats"];
  value: string | null;
  placeholder?: string;
  label?: string;
  onChange: (id: string | null) => void;
}) {
  const byId = new Map(seats.map((s) => [s.id, s]));
  return (
    <Select
      className="w-full"
      size="lg"
      label={label}
      placeholder={placeholder}
      value={value}
      renderValue={(val) => {
        const seat = val ? byId.get(val as string) : undefined;
        if (!seat) return placeholder;
        return `${seat.name}${seat.alive ? "" : " (dead)"}`;
      }}
      side="top"
      collisionPadding={12}
      onValueChange={(val) => onChange((val as string) || null)}
    >
      {seats.map((seat, index) => {
        const color = seatColor(seat.seat ?? index);
        return (
          <Select.Option key={seat.id} value={seat.id}>
            <span className="inline-flex items-center gap-2">
              <span className="picker-chip-dot" style={{ backgroundColor: color.fg }} aria-hidden />
              <span style={{ color: seat.alive ? color.fg : undefined }}>
                {seat.name}
                {!seat.alive ? " (dead)" : ""}
              </span>
            </span>
          </Select.Option>
        );
      })}
    </Select>
  );
}

function GrimoireNotes({ seats }: { seats: GrimoireSeat[] }) {
  const notes: { key: string; label: string; tone: "drunk" | "poison" | "herring" }[] = [];
  for (const s of seats) {
    if (s.isDrunk) notes.push({ key: `${s.playerId}-drk`, label: `Drunk: ${s.name} (saw ${s.believedRoleName})`, tone: "drunk" });
    if (s.poisoned) notes.push({ key: `${s.playerId}-psn`, label: `Poisoned: ${s.name}`, tone: "poison" });
    if (s.isRedHerring) notes.push({ key: `${s.playerId}-rh`, label: `Red Herring: ${s.name}`, tone: "herring" });
  }
  if (notes.length === 0) return null;
  return (
    <div className="grimoire-notes">
      {notes.map((n) => (
        <span key={n.key} className={`grimoire-note is-${n.tone}`}>
          {n.label}
        </span>
      ))}
    </div>
  );
}

function MultiTargetSelect({
  targets,
  picks,
  chooseCount,
  onSavePicks,
}: {
  targets: PlayerView["seats"];
  picks: string[];
  chooseCount: number;
  onSavePicks: (ids: string[]) => void;
}) {
  const [slotValues, setSlotValues] = useState<(string | null)[]>(() =>
    Array.from({ length: chooseCount }, (_, i) => picks[i] ?? null),
  );

  // Sync from external changes (e.g. tapping seats on the table, Clear button, or new prompt)
  const picksKey = picks.join(",");
  useEffect(() => {
    setSlotValues((prev) => {
      const prevIds = prev.filter((x): x is string => Boolean(x));
      if (prev.length === chooseCount && prevIds.join(",") === picksKey) {
        return prev;
      }
      return Array.from({ length: chooseCount }, (_, i) => picks[i] ?? null);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picksKey, chooseCount]);

  if (chooseCount === 1) {
    return (
      <PlayerSelect
        seats={targets}
        value={picks[0] ?? null}
        placeholder="Choose a player…"
        onChange={(id) => onSavePicks(id ? [id] : [])}
      />
    );
  }
  const slots = Array.from({ length: chooseCount }, (_, idx) => idx);
  const labels = ["First player…", "Second player…", "Third player…"];
  return (
    <div className={chooseCount === 2 ? "grid grid-cols-2 gap-2" : "target-select-grid-3"}>
      {slots.map((slot) => {
        const otherPicks = slotValues.filter((v, i): v is string => Boolean(v) && i !== slot);
        return (
          <PlayerSelect
            key={slot}
            seats={targets.filter((s) => !otherPicks.includes(s.id))}
            value={slotValues[slot] ?? null}
            placeholder={labels[slot] ?? `Player ${slot + 1}…`}
            onChange={(id) => {
              const nextSlots = Array.from({ length: chooseCount }, (_, i) =>
                i === slot ? id : (slotValues[i] ?? null),
              );
              setSlotValues(nextSlots);
              onSavePicks(nextSlots.filter((x): x is string => Boolean(x)));
            }}
          />
        );
      })}
    </div>
  );
}

function NightPanel({
  saving,
  prompt,
  picks,
  targets,
  chooseCount,
  believedRole,
  hidden,
  tapWord,
  onViewTable,
  onSavePicks,
}: {
  saving: boolean;
  prompt: NonNullable<PlayerView["you"]["nightPrompt"]>;
  picks: string[];
  targets: PlayerView["seats"];
  chooseCount: number;
  believedRole: PlayerView["you"]["believedRole"];
  hidden: boolean;
  tapWord: string;
  onViewTable?: () => void;
  onSavePicks: (ids: string[]) => void;
}) {
  const showBody =
    !prompt.infoLines ||
    prompt.infoLines.length === 0 ||
    prompt.body.trim() !== prompt.infoLines.join(" ").trim();
  const maskToken = hidden || prompt.kind === "sleep";
  const pickedNames = picks
    .map((id) => targets.find((t) => t.id === id)?.name)
    .filter((n): n is string => Boolean(n));
  const complete = picks.length === chooseCount;

  return (
    <LayerCard>
      <LayerCard.Secondary>{prompt.title}</LayerCard.Secondary>
      <LayerCard.Primary>
        <div className="mb-2 flex items-start gap-2.5">
          {prompt.kind === "sleep" ? (
            <img src="/ui/moon-night.webp" alt="" className="role-token role-token-sm" aria-hidden="true" />
          ) : maskToken ? (
            <span className="role-token role-token-sm text-kumo-subtle" aria-hidden>
              <EyeSlash size={16} />
            </span>
          ) : (
            <RoleToken role={believedRole} size="sm" />
          )}
          <div className="min-w-0 flex-1">
            {showBody && (
              <p className="text-sm text-kumo-subtle">
                {prompt.grimoire ? "Grimoire is open on the table above." : prompt.body}
              </p>
            )}
            {prompt.infoLines?.map((line) => (
              <p key={line} className="font-medium">
                {line}
              </p>
            ))}
          </div>
        </div>
        {prompt.evilInfo && (
          <div className="mb-2 text-sm">
            {prompt.evilInfo.demonName && (
              <p className="flex flex-wrap items-center gap-1.5">
                <span className="team-tag is-demon">
                  <span className="team-tag-kind">Demon</span>
                  {prompt.evilInfo.demonName}
                </span>
              </p>
            )}
            {prompt.evilInfo.minionNames && (
              <p className="flex flex-wrap items-center gap-1.5">
                {prompt.evilInfo.minionNames.length === 0 && <span>Minions: none</span>}
                {prompt.evilInfo.minionNames.map((n) => (
                  <span key={n} className="team-tag is-minion">
                    <span className="team-tag-kind">Minion</span>
                    {n}
                  </span>
                ))}
              </p>
            )}
            {prompt.evilInfo.bluffs && <p>Bluffs: {prompt.evilInfo.bluffs.join(", ")}</p>}
          </div>
        )}
        {prompt.grimoire && onViewTable && (
          <div className="mb-2">
            <Button variant="outline" size="sm" className="w-full" onClick={onViewTable}>
              <Eye size={15} aria-hidden /> View Grimoire on table
            </Button>
          </div>
        )}
        {prompt.kind === "choose" && (
          <div className="flex flex-col gap-2">
            <MultiTargetSelect
              targets={targets}
              picks={picks}
              chooseCount={chooseCount}
              onSavePicks={onSavePicks}
            />
            <div className={`night-autosave-status ${!saving && complete ? "is-saved" : ""}`} role="status">
              <span className="night-autosave-text">
                {saving ? "Saving…" : complete ? (
                  <>
                    <CheckCircle size={15} weight="fill" aria-hidden />
                    Saved: {pickedNames.join(" & ")} · locks at 0:00
                  </>
                ) : picks.length > 0 ? (
                  <>
                    Saved {picks.length} of {chooseCount} · pick {chooseCount - picks.length} more before 0:00
                  </>
                ) : prompt.allowSkip ? (
                  <>Optional · {tapWord.toLowerCase()} a seat or leave blank to skip at 0:00</>
                ) : (
                  <>{tapWord} a seat or pick above · locks at 0:00</>
                )}
              </span>
              {picks.length > 0 && (
                <button
                  type="button"
                  className="night-autosave-clear"
                  onClick={() => onSavePicks([])}
                >
                  {prompt.allowSkip ? "Skip" : "Clear"}
                </button>
              )}
            </div>
          </div>
        )}
      </LayerCard.Primary>
    </LayerCard>
  );
}

function DayPrePickPanel({
  saving,
  prompt,
  picks,
  targets,
  hidden,
  onSavePicks,
}: {
  saving: boolean;
  prompt: NonNullable<PlayerView["you"]["dayPrePickPrompt"]>;
  picks: string[];
  targets: PlayerView["seats"];
  hidden: boolean;
  onSavePicks: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const chooseCount = prompt.chooseCount ?? 1;
  const pickedNames = picks
    .map((id) => targets.find((t) => t.id === id)?.name)
    .filter((n): n is string => Boolean(n));
  const hasSaved = pickedNames.length > 0;

  if (!open) {
    return (
      <button
        type="button"
        className={`prepick-trigger ${hasSaved ? "has-saved" : ""}`}
        onClick={() => setOpen(true)}
      >
        <Moon size={16} weight={hasSaved ? "fill" : "bold"} aria-hidden />
        <span className="truncate">
          {saving ? "Saving…" : hasSaved
            ? hidden
              ? "Tonight's target: Saved"
              : `Tonight: ${pickedNames.join(" & ")}`
            : "Pre-pick for tonight"}
        </span>
      </button>
    );
  }

  return (
    <div className="prepick-panel">
      <div className="slayer-panel-head">
        <div>
          <div className="slayer-panel-title">{hidden ? "Tonight's target" : `${prompt.title} — tonight`}</div>
          <div className="slayer-panel-sub">
            Optional · auto-fills when night begins so you don't need to touch your phone.
          </div>
        </div>
        <button
          type="button"
          className="slayer-panel-close"
          aria-label="Close pre-pick"
          onClick={() => setOpen(false)}
        >
          <X size={16} />
        </button>
      </div>
      <MultiTargetSelect
        targets={targets}
        picks={picks}
        chooseCount={chooseCount}
        onSavePicks={onSavePicks}
      />
      <div className={`night-autosave-status ${!saving && pickedNames.length === chooseCount ? "is-saved" : ""}`}>
        <span className="night-autosave-text">
          {saving ? "Saving…" : hasSaved ? (
            <>
              <CheckCircle size={15} weight="fill" aria-hidden />
              Pre-picked: {pickedNames.join(" & ")}
            </>
          ) : (
            <>No pre-pick set</>
          )}
        </span>
        {hasSaved && (
          <button
            type="button"
            className="night-autosave-clear"
            onClick={() => onSavePicks([])}
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

function ExilePanel({
  seats,
  onExile,
}: {
  seats: PlayerView["seats"];
  onExile: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [targetId, setTargetId] = useState<string | null>(null);
  if (!open) {
    return (
      <Button
        className="mobile-action-btn w-full"
        variant="outline"
        size="lg"
        disabled={seats.length === 0}
        onClick={() => setOpen(true)}
      >
        Call exile
      </Button>
    );
  }
  const chosen = seats.find((s) => s.id === targetId) ?? null;
  return (
    <div className="nominate-panel">
      <div className="slayer-panel-head">
        <div className="min-w-0 flex-1">
          <div className="slayer-panel-title">Call for exile</div>
          <div className="slayer-panel-sub">Any living player may start an exile vote on a Traveller.</div>
        </div>
        <button type="button" className="slayer-panel-close" aria-label="Cancel exile" onClick={() => setOpen(false)}>
          <X size={18} />
        </button>
      </div>
      <PlayerSelect seats={seats} value={targetId} placeholder="Choose a Traveller…" onChange={setTargetId} />
      <Button
        className="mobile-cta-btn w-full"
        variant="primary"
        size="lg"
        disabled={!chosen}
        onClick={() => {
          if (!chosen) return;
          setOpen(false);
          setTargetId(null);
          onExile(chosen.id);
        }}
      >
        {chosen ? `Exile ${chosen.name}` : "Choose a Traveller"}
      </Button>
    </div>
  );
}

function GunslingerPanel({
  seats,
  onShoot,
}: {
  seats: PlayerView["seats"];
  onShoot: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [targetId, setTargetId] = useState<string | null>(null);
  if (!open) {
    return (
      <Button className="mobile-action-btn w-full" variant="secondary" size="lg" onClick={() => setOpen(true)}>
        Gunslinger shot
      </Button>
    );
  }
  const chosen = seats.find((s) => s.id === targetId) ?? null;
  return (
    <div className="nominate-panel">
      <div className="slayer-panel-head">
        <div className="min-w-0 flex-1">
          <div className="slayer-panel-title">Gunslinger</div>
          <div className="slayer-panel-sub">After the first vote, choose a player who voted: they die.</div>
        </div>
        <button type="button" className="slayer-panel-close" aria-label="Cancel shot" onClick={() => setOpen(false)}>
          <X size={18} />
        </button>
      </div>
      <PlayerSelect seats={seats} value={targetId} placeholder="Choose a voter…" onChange={setTargetId} />
      <Button
        className="mobile-cta-btn w-full"
        variant="primary"
        size="lg"
        disabled={!chosen}
        onClick={() => {
          if (!chosen) return;
          setOpen(false);
          setTargetId(null);
          onShoot(chosen.id);
        }}
      >
        {chosen ? `Shoot ${chosen.name}` : "Choose a voter"}
      </Button>
    </div>
  );
}

function NominatePanel({
  seats,
  onNominate,
}: {
  seats: PlayerView["seats"];
  onNominate: (id: string) => void;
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
      <Button
        className="mobile-cta-btn w-full"
        variant="primary"
        size="lg"
        disabled={seats.length === 0}
        onClick={() => setOpen(true)}
      >
        <Hand size={20} weight="bold" aria-hidden />
        Nominate a player
      </Button>
    );
  }

  const chosen = seats.find((s) => s.id === targetId) ?? null;

  return (
    <div className="nominate-panel">
      <div className="slayer-panel-head">
        <div className="min-w-0 flex-1">
          <div className="slayer-panel-title">Nominate for execution</div>
          <div className="slayer-panel-sub">Choose a player to put up for a town vote.</div>
        </div>
        <button
          type="button"
          className="slayer-panel-close"
          aria-label="Cancel nomination"
          onClick={() => {
            setOpen(false);
            setTargetId(null);
          }}
        >
          <X size={18} />
        </button>
      </div>

      <PlayerSelect
        seats={seats}
        value={targetId}
        placeholder="Choose a player…"
        onChange={setTargetId}
      />

      <div className="flex gap-2">
        <Button
          className="mobile-cta-btn flex-1"
          variant="primary"
          size="lg"
          disabled={!chosen}
          onClick={() => {
            if (!chosen) return;
            setOpen(false);
            setTargetId(null);
            onNominate(chosen.id);
          }}
        >
          <Hand size={19} weight="bold" aria-hidden />
          {chosen ? `Nominate ${chosen.name}` : "Choose a player"}
        </Button>
        <Button
          className="mobile-action-btn"
          variant="secondary"
          size="lg"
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
        <Crosshair size={20} weight="bold" aria-hidden />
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
          <X size={18} />
        </button>
      </div>

      <PlayerSelect
        seats={seats}
        value={targetId}
        placeholder="Choose a target…"
        onChange={setTargetId}
      />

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
          <Crosshair size={20} weight="bold" aria-hidden />
          {chosen ? `Shoot ${chosen.name}` : "Choose a target"}
        </button>
        <Button
          className="mobile-action-btn"
          variant="secondary"
          size="lg"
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

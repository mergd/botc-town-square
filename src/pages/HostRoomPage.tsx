import { votePosition } from "@/components/VoteHand";
import { isDevMode } from "@/lib/devMode";
import { useEffect, useMemo, useState } from "react";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { Link, useParams } from "react-router-dom";
import {
  BookOpen,
  CornersOut,
  Crown,
  Play,
  Robot,
  SpeakerHigh,
  SpeakerSlash,
  X,
} from "@phosphor-icons/react";
import { Badge, Button, ClipboardText, Collapsible, LayerCard, Text } from "@fldr/ui";
import { EventLog } from "@/components/EventLog";
import { GameOverBanner } from "@/components/GameOverBanner";
import { GameTimer } from "@/components/GameTimer";
import { HostGameControls, HostPlayerManager, HostSettingsForm, LobbyNameForm } from "@/components/HostControls";
import { HostOnboardingModal } from "@/components/HostOnboardingModal";
import { formatTypingLine } from "@/components/JournalFeed";
import { LobbySeatList } from "@/components/LobbySeatList";
import { NightCountdown } from "@/components/NightCountdown";
import { PhaseDial } from "@/components/PhaseDial";
import { ScriptList, ScriptSheet } from "@/components/ScriptSheet";
import { StandingsBoard } from "@/components/StandingsBoard";
import { ActionToast } from "@/components/ActionToast";
import { TownSquare } from "@/components/TownSquare";
import { TvModeControls } from "@/components/TvModeControls";
import { VoteBreakdown } from "@/components/VoteBreakdown";
import { getScript } from "@/engine/scripts";
import { fetchQr, sendAction, startRoom, updateLobby, type RoomPayload } from "@/lib/api";
import { designatedHostAfterRemoval } from "@/lib/designatedHost";
import { loadSoundEnabled, saveSoundEnabled, stopHostSpeech, unlockHostAudio } from "@/lib/hostAudio";
import { ColoredText } from "@/components/ColoredText";
import { loadHost } from "@/lib/session";
import { useCountdown } from "@/lib/useCountdown";
import { useHostCues } from "@/lib/useHostCues";
import { useRoom } from "@/lib/useRoom";
import { useSeatOrder } from "@/lib/useSeatOrder";
import { useTvMode } from "@/lib/useTvMode";
import type { HostView, PlayerStanding } from "@/engine/types";

export default function HostRoomPage() {
  const { code: raw = "" } = useParams();
  const code = raw.toUpperCase();
  const [hostToken, setHostToken] = useState<string | null>(() => loadHost(code)?.hostToken ?? null);
  const [qr, setQr] = useState<string | null>(null);
  const [joinUrl, setJoinUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(() => loadSoundEnabled());
  const [drawerOverride, setDrawerOverride] = useState<"none" | "host" | "script" | null>(null);
  const { tvMode, browserFullscreen, enterTvMode, exitTvMode, reenterFullscreen } = useTvMode();

  useEffect(() => {
    if (tvMode) setDrawerOverride("none");
  }, [tvMode]);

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
    if (!next) stopHostSpeech();
  };

  const fail = (err: unknown) => setError(err instanceof Error ? err.message : "Something went wrong");
  const { seats, move, reorder } = useSeatOrder(code, hostToken, lobby?.seats ?? [], applyPayload, fail);
  const canStart = seats.length >= 5 && seats.length <= 15;
  const designatedHostId = lobby?.designatedHostId ?? null;
  const designatedHostName = useMemo(
    () => lobby?.seats.find((s) => s.id === designatedHostId)?.name ?? null,
    [lobby?.seats, designatedHostId],
  );
  const hasMobileHost = Boolean(designatedHostId);
  const onboardKey = `town-square-onboarded:${code}`;
  const [onboardDismissed, setOnboardDismissed] = useState(() => {
    try {
      return typeof window !== "undefined" && sessionStorage.getItem(onboardKey) === "1";
    } catch {
      return false;
    }
  });
  const dismissOnboarding = () => {
    setOnboardDismissed(true);
    try {
      sessionStorage.setItem(onboardKey, "1");
    } catch {
      // ignore storage errors
    }
  };
  const showOnboarding = Boolean(
    lobby && lobby.phase === "lobby" && !lobby.name && !onboardDismissed && seats.length === 0,
  );
  useEffect(() => {
    setDrawerOverride(null);
  }, [hasMobileHost]);
  const activeDrawer: "none" | "host" | "script" = drawerOverride ?? (hasMobileHost ? "none" : "host");
  const toggleDrawer = (target: "host" | "script") =>
    setDrawerOverride(activeDrawer === target ? "none" : target);

  const patchLobby = async (patch: {
    name?: string | null;
    settings?: Partial<NonNullable<typeof lobby>["settings"]>;
    kickId?: string;
    rename?: { playerId: string; name: string };
    designatedHostId?: string | null;
    addBots?: number;
    clearBots?: boolean;
  }) => {
    if (!hostToken || !lobby) return;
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
      applyPayload(await updateLobby(code, hostToken, patch));
    } catch (err) {
      setLobby(previous);
      fail(err);
      throw err;
    }
  };

  const isInGame = Boolean(hostView && hostView.phase !== "lobby");

  useHotkeys(
    [
      { hotkey: "M", callback: () => toggleSound(), options: { enabled: Boolean(hostToken) } },
      { hotkey: "S", callback: () => toggleDrawer("script"), options: { enabled: Boolean(hostToken) && isInGame && !tvMode } },
      { hotkey: "H", callback: () => toggleDrawer("host"), options: { enabled: Boolean(hostToken) && isInGame && !tvMode } },
      { hotkey: "Escape", callback: () => setDrawerOverride("none"), options: { enabled: Boolean(hostToken) && activeDrawer !== "none" } },
    ],
    { ignoreInputs: true },
  );

  if (!hostToken) {
    return (
      <main className="page-shell grid min-h-dvh place-items-center text-center">
        <div className="flex flex-col items-center gap-3">
          <p>This host screen needs the original host device.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link to={`/join/${code}`}>
              <Button className="mobile-action-btn" variant="primary" size="lg">Join as player</Button>
            </Link>
            <Link to="/">
              <Button className="mobile-action-btn" variant="secondary" size="lg">Home</Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const scriptName = getScript(hostView?.settings.scriptId ?? lobby?.settings.scriptId).name;

  return (
    <main
      className={`page-shell ${isInGame ? "page-shell-tv" : "page-shell-host"} ${tvMode ? "is-tv-mode" : ""} flex min-h-dvh flex-col gap-2 sm:gap-3`}
      data-phase={hostView?.phase ?? lobby?.phase ?? "lobby"}
      data-tv-mode={tvMode ? "on" : "off"}
    >
      {showOnboarding && (
        <HostOnboardingModal
          code={code}
          onSaveName={(name) => patchLobby({ name })}
          onDismiss={dismissOnboarding}
        />
      )}
      <header className={isInGame ? "tv-hud" : "flex flex-wrap items-end justify-between gap-2 sm:gap-3"}>
        <div className="min-w-0">
          {!isInGame && <Text variant="secondary">{lobby?.name || "Town Square"}</Text>}
          <div className="flex flex-wrap items-baseline gap-2.5 sm:gap-3">
            <h1 className="host-room-code text-2xl font-semibold tracking-tight sm:text-4xl">{code}</h1>
            {tvMode && hostView && hostView.timer.kind !== "none" && (
              <GameTimer
                kind={hostView.timer.kind}
                remainingMs={remainingMs}
                paused={hostView.timer.paused}
                variant="hud"
              />
            )}
            {isInGame ? (
              <span className="tv-hud-meta">
                {lobby?.name && (
                  <>
                    <span>{lobby.name}</span>
                    <span className="tv-hud-dot" aria-hidden>·</span>
                  </>
                )}
                <span>{scriptName}</span>
                {designatedHostName && (
                  <>
                    <span className="tv-hud-dot" aria-hidden>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Crown size={12} weight="fill" aria-hidden />
                      {designatedHostName}
                    </span>
                  </>
                )}
              </span>
            ) : (
              <>
                <Badge variant="info">{hostView ? phaseName(hostView) : (lobby?.phase ?? "lobby")}</Badge>
                <Badge variant="neutral">{scriptName}</Badge>
                {designatedHostName && (
                  <Badge variant="neutral">
                    <Crown size={12} weight="fill" aria-hidden />
                    Host: {designatedHostName}
                  </Badge>
                )}
              </>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {!tvMode && hostView && hostView.timer.kind !== "none" && (
            <GameTimer
              kind={hostView.timer.kind}
              remainingMs={remainingMs}
              paused={hostView.timer.paused}
              variant="hud"
            />
          )}
          {!tvMode && isInGame && (
            <>
              <Button
                className="mobile-header-btn"
                variant={activeDrawer === "script" ? "primary" : "secondary"}
                size="sm"
                aria-pressed={activeDrawer === "script"}
                onClick={() => toggleDrawer("script")}
              >
                <BookOpen size={17} aria-hidden />
                Script
              </Button>
              <Button
                className="mobile-header-btn"
                variant={activeDrawer === "host" ? "primary" : "secondary"}
                size="sm"
                aria-pressed={activeDrawer === "host"}
                onClick={() => toggleDrawer("host")}
              >
                <Crown size={17} weight={activeDrawer === "host" ? "fill" : "regular"} aria-hidden />
                Host
              </Button>
            </>
          )}
          {!tvMode && (
            <Button
              className="mobile-header-btn"
              variant="secondary"
              size="sm"
              aria-pressed={soundOn}
              onClick={toggleSound}
            >
              {soundOn ? <SpeakerHigh size={17} /> : <SpeakerSlash size={17} />}
              {soundOn ? "Sound" : "Muted"}
            </Button>
          )}
          {!tvMode && (
            <Button
              className="mobile-header-btn"
              variant="secondary"
              size="sm"
              aria-pressed={false}
              onClick={enterTvMode}
            >
              <CornersOut size={17} />
              TV
            </Button>
          )}
        </div>
      </header>

      {tvMode && (
        <TvModeControls
          browserFullscreen={browserFullscreen}
          soundOn={soundOn}
          isInGame={isInGame}
          activeDrawer={activeDrawer}
          onToggleSound={toggleSound}
          onToggleDrawer={toggleDrawer}
          onExitTv={() => {
            setDrawerOverride(null);
            exitTvMode();
          }}
          onReenterFullscreen={reenterFullscreen}
        />
      )}

      {!lobby && !roomError && (
        <div className="py-8 text-center text-kumo-subtle">Loading room…</div>
      )}

      {!lobby && roomError && (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-kumo-danger">{roomError}</p>
          <Link to="/">
            <Button className="mobile-action-btn" variant="primary" size="lg">Back to home</Button>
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
              <div className="mt-4">
                <LobbyNameForm
                  value={lobby.name}
                  onSave={(name) => patchLobby({ name }).then(() => undefined, () => undefined)}
                />
              </div>
            </LayerCard.Primary>
          </LayerCard>
          <LayerCard>
            <LayerCard.Secondary>Seats · clockwise (drag to reorder · crown for mobile host)</LayerCard.Secondary>
            <LayerCard.Primary>
              <LobbySeatList
                seats={seats}
                designatedHostId={designatedHostId}
                onMove={move}
                onReorder={reorder}
                onRename={(playerId, name) => patchLobby({ rename: { playerId, name } })}
                onKick={(playerId) => void patchLobby({ kickId: playerId }).catch(() => undefined)}
                onSetDesignatedHost={(playerId) => void patchLobby({ designatedHostId: playerId }).catch(() => undefined)}
              />
              {isDevMode() && (
<div className="mt-3 flex flex-wrap gap-2">
                {seats.length < 7 && (
                  <Button
                    type="button"
                    className="mobile-action-btn"
                    variant="secondary"
                    size="sm"
                    onClick={() => void patchLobby({ addBots: 7 - seats.length }).catch(() => undefined)}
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
                  disabled={seats.length >= 15}
                  onClick={() => void patchLobby({ addBots: 1 }).catch(() => undefined)}
                >
                  <Robot size={16} weight="bold" aria-hidden />
                  +1 Bot
                </Button>
                {seats.some((s) => s.isBot) && (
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
              <Collapsible.Root className="mt-4">
                <Collapsible.DefaultTrigger>Game settings</Collapsible.DefaultTrigger>
                <Collapsible.DefaultPanel>
                  <HostSettingsForm
                    settings={lobby.settings}
                    onChange={(settings) => void patchLobby({ settings }).catch(() => undefined)}
                  />
                </Collapsible.DefaultPanel>
              </Collapsible.Root>
              <ScriptSheet scriptId={lobby.settings.scriptId} />
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <Button
                  className="mobile-cta-btn w-full sm:w-auto"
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
                  <Play size={20} weight="fill" aria-hidden />
                  Start game
                </Button>
              </div>
              <p className="mt-2 text-sm text-kumo-subtle">Need 5 to 15 players. {seats.length} seated.</p>
              {lobby.standings && lobby.standings.length > 0 && (
                <div className="mt-4">
                  <StandingsBoard standings={lobby.standings} />
                </div>
              )}
            </LayerCard.Primary>
          </LayerCard>
        </div>
      )}

      {hostView && hostView.phase !== "lobby" && (
        <HostGame
          code={code}
          hostToken={hostToken}
          view={hostView}
          remainingMs={remainingMs}
          standings={lobby?.standings}
          designatedHostId={designatedHostId}
          activeDrawer={activeDrawer}
          onCloseDrawer={() => setDrawerOverride("none")}
          onSetDesignatedHost={(playerId) => patchLobby({ designatedHostId: playerId })}
          onPayload={applyPayload}
          onError={fail}
        />
      )}

      {(error || (lobby && roomError)) && <p className="text-kumo-danger">{error ?? roomError}</p>}
    </main>
  );
}

function HostGame({
  code,
  hostToken,
  view,
  remainingMs,
  standings,
  designatedHostId,
  activeDrawer,
  onCloseDrawer,
  onSetDesignatedHost,
  onPayload,
  onError,
}: {
  code: string;
  hostToken: string;
  view: HostView;
  remainingMs: number | null;
  standings?: PlayerStanding[];
  designatedHostId: string | null;
  activeDrawer: "none" | "host" | "script";
  onCloseDrawer: () => void;
  onSetDesignatedHost: (playerId: string | null) => Promise<void>;
  onPayload: (payload: RoomPayload) => void;
  onError: (error: unknown) => void;
}) {
  const [showFinalTable, setShowFinalTable] = useState(false);

  useEffect(() => {
    if (view.phase !== "gameover") setShowFinalTable(false);
  }, [view.phase]);

  const act = (action: Parameters<typeof sendAction>[2]) =>
    sendAction(code, { hostToken }, action).then(onPayload).catch((err) => {
      onError(err);
      throw err;
    });

  const isGameOver = view.phase === "gameover";

  return (
    <div className={isGameOver ? "tv-gameover-layout" : "tv-stage-layout"}>
      <ActionToast announcement={view.lastAnnouncement} seats={view.seats} />

      {isGameOver ? (
        <section className="tv-gameover-screen">
          {showFinalTable ? (
            <div className="tv-gameover-table-view">
              <div className="tv-gameover-bar">
                <span className="tv-chat-title">Final Table · {view.winner === "good" ? "Good Wins" : "Evil Wins"}</span>
                <Button variant="secondary" size="sm" onClick={() => setShowFinalTable(false)}>
                  Back to results
                </Button>
              </div>
              <div className="tv-table-stage">
                <TownSquare seats={view.seats} />
              </div>
            </div>
          ) : (
            <div className="tv-gameover-content">
              <GameOverBanner
                winner={view.winner}
                winReason={view.winReason}
                seats={view.seats}
                grimoire={view.grimoire}
                standings={standings}
                showRoster
                wide
                newGameVoteCount={view.newGameVoteCount}
                newGameVoteThreshold={view.newGameVoteThreshold}
                onRestart={() => void act({ type: "restartGame" }).catch(() => undefined)}
                onLobby={() => void act({ type: "playAgain" }).catch(() => undefined)}
              />
              <div className="tv-gameover-footer">
                <Button variant="ghost" size="sm" onClick={() => setShowFinalTable(true)}>
                  View final table
                </Button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <>
          <section className="tv-center-stage">
            <div className="tv-phase-head">
              <PhaseDial
                phase={view.phase}
                nightNumber={view.nightNumber}
                dayNumber={view.dayNumber}
                winner={view.winner}
                size="lg"
                cycleId={view.startedAt}
              />
              {view.phase === "dawn" && view.dawnMessage && (
                <div className="tv-callout">
                  <ColoredText text={view.dawnMessage} seats={view.seats} />
                </div>
              )}
              {view.currentNomination && (
                <div className="tv-callout">
                  <ColoredText text={view.currentNomination.nominatorName} seats={view.seats} /> nominates{" "}
                  <ColoredText text={view.currentNomination.nomineeName} seats={view.seats} />
                  <div className="tv-callout-sub">
                    <VoteBreakdown
                      nomination={view.currentNomination}
                      voteThreshold={view.voteThreshold}
                      seats={view.seats}
                      summary={`${view.currentNomination.yesCount} yes · ${view.currentNomination.noCount} no · need ${view.voteThreshold}`}
                    />
                  </div>
                </div>
              )}
              {view.currentExile && (
                <div className="tv-callout">
                  <ColoredText text={view.currentExile.callerName} seats={view.seats} /> calls to exile{" "}
                  <ColoredText text={view.currentExile.travellerName} seats={view.seats} />
                  <div className="tv-callout-sub">
                    {view.currentExile.yesCount} yes · {view.currentExile.noCount} no · need {view.currentExile.threshold}
                  </div>
                </div>
              )}
              {view.onBlock && !view.currentNomination && (
                <div className="tv-callout-sub">
                  On the block: <ColoredText text={view.onBlock.name} seats={view.seats} /> ({view.onBlock.votes} votes)
                </div>
              )}
              {(view.phase === "discussion" || (view.phase === "nominations" && !view.currentNomination)) &&
                view.skipCount > 0 && (
                  <div className="tv-callout-sub">
                    {view.skipCount} / {view.skipThreshold} ready to{" "}
                    {view.phase === "discussion" ? "start nominations" : "end day"}
                  </div>
                )}
              {view.executionMessage && view.phase !== "night" && view.phase !== "dawn" && (
                <div className="tv-callout">
                  <ColoredText text={view.executionMessage} seats={view.seats} />
                </div>
              )}
              {view.phase === "night" && (
                <NightCountdown remainingMs={remainingMs} totalSeconds={view.settings.nightSeconds ?? 20} />
              )}
            </div>

            <div className="tv-table-stage">
              <TownSquare
                seats={view.seats}
                vote={votePosition(view.currentNomination, remainingMs)}
                highlightId={view.currentNomination?.nomineeId ?? view.lastSlayerShot?.targetId}
                dealKey={view.startedAt}
              />
            </div>
          </section>

          <aside className="tv-chat-rail" aria-label="Town activity feed">
            <div className="tv-chat-head">
              <span className="tv-chat-title">Town Feed</span>
              <span className="tv-chat-count">{view.publicLog.length}</span>
            </div>
            {view.nominationsToday.length > 0 && view.phase !== "night" && (
              <div className="tv-votes-strip">
                {view.nominationsToday.map((rec, i) => (
                  <div key={`${rec.nominatorName}-${rec.nomineeName}-${i}`} className="tv-vote-pill">
                    <span className="truncate">
                      {rec.nominatorName} → {rec.nomineeName}
                    </span>
                    <span className="shrink-0 text-kumo-subtle">
                      {rec.tally}/{rec.threshold}
                      {rec.tied ? " tied" : rec.onBlock ? " block" : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="tv-chat-body">
              <EventLog entries={view.publicLog} seats={view.seats} variant="stream" />
            </div>
            {formatTypingLine(view.typingNames ?? []) && (
              <div className="chat-typing-row" aria-live="polite">
                <span className="chat-typing-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span>{formatTypingLine(view.typingNames ?? [])}</span>
              </div>
            )}
          </aside>
        </>
      )}

      {activeDrawer !== "none" && (
        <div className="tv-drawer" role="dialog" aria-label={activeDrawer === "host" ? "Host controls" : "Script"}>
          <div className="tv-drawer-head">
            <span className="tv-drawer-title">
              {activeDrawer === "host" ? "Host controls" : getScript(view.settings.scriptId).name}
            </span>
            <button
              type="button"
              className="slayer-panel-close"
              aria-label="Close panel"
              onClick={onCloseDrawer}
            >
              <X size={16} />
            </button>
          </div>
          <div className="tv-drawer-body">
            {activeDrawer === "host" ? (
              <div className="flex flex-col gap-4">
                <HostGameControls view={view} onAction={act} />
                <Collapsible.Root>
                  <Collapsible.DefaultTrigger>Players &amp; player host</Collapsible.DefaultTrigger>
                  <Collapsible.DefaultPanel>
                    <p className="mb-2 text-xs text-kumo-subtle">
                      Select the crown to let a player run host controls from their device (without seeing secret roles).
                    </p>
                    <HostPlayerManager
                      seats={view.seats}
                      designatedHostId={designatedHostId}
                      onRename={(playerId, name) => act({ type: "renamePlayer", playerId, name })}
                      onSetDesignatedHost={onSetDesignatedHost}
                    />
                  </Collapsible.DefaultPanel>
                </Collapsible.Root>
              </div>
            ) : (
              <ScriptList scriptId={view.settings.scriptId} />
            )}
          </div>
        </div>
      )}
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

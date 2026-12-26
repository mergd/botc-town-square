import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  CornersIn,
  CornersOut,
  Crosshair,
  Crown,
  Play,
  Robot,
  SpeakerHigh,
  SpeakerSlash,
} from "@phosphor-icons/react";
import { Badge, Button, ClipboardText, Collapsible, LayerCard, Text } from "@fldr/ui";
import { EventLog } from "@/components/EventLog";
import { GameOverBanner } from "@/components/GameOverBanner";
import { HostGameControls, HostPlayerManager, HostSettingsForm, LobbyNameForm } from "@/components/HostControls";
import { LobbySeatList } from "@/components/LobbySeatList";
import { ReadyStatus } from "@/components/ReadyStatus";
import { RoleToken } from "@/components/RoleToken";
import { ScriptSheet } from "@/components/ScriptSheet";
import { ActionToast } from "@/components/ActionToast";
import { TownSquare } from "@/components/TownSquare";
import { getScript } from "@/engine/scripts";
import { fetchQr, sendAction, startRoom, updateLobby, type RoomPayload } from "@/lib/api";
import { loadSoundEnabled, saveSoundEnabled, stopHostSpeech, unlockHostAudio } from "@/lib/hostAudio";
import { ColoredText } from "@/components/ColoredText";
import { seatColor } from "@/lib/playerColor";
import { loadHost } from "@/lib/session";
import { useCountdown } from "@/lib/useCountdown";
import { useHostCues } from "@/lib/useHostCues";
import { formatMs, useRoom } from "@/lib/useRoom";
import { useSeatOrder } from "@/lib/useSeatOrder";
import type { HostView } from "@/engine/types";

export default function HostRoomPage() {
  const { code: raw = "" } = useParams();
  const code = raw.toUpperCase();
  const [hostToken, setHostToken] = useState<string | null>(() => loadHost(code)?.hostToken ?? null);
  const [qr, setQr] = useState<string | null>(null);
  const [joinUrl, setJoinUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(() => loadSoundEnabled());
  const [fullscreen, setFullscreen] = useState(false);
  const [hostPanelOverride, setHostPanelOverride] = useState<boolean | null>(null);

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
  useEffect(() => {
    setHostPanelOverride(null);
  }, [hasMobileHost]);
  const showHostControls = hostPanelOverride ?? !hasMobileHost;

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
      nextLobby = {
        ...nextLobby,
        seats: nextLobby.seats.filter((seat) => seat.id !== patch.kickId),
        designatedHostId: nextLobby.designatedHostId === patch.kickId ? null : nextLobby.designatedHostId,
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

  return (
    <main
      className="page-shell page-shell-host flex min-h-dvh flex-col gap-2 sm:gap-3"
      data-phase={hostView?.phase ?? lobby?.phase ?? "lobby"}
    >
      <header className="flex flex-wrap items-end justify-between gap-2 sm:gap-3">
        <div>
          <Text variant="secondary">{lobby?.name || "Town Square"}</Text>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="host-room-code text-2xl font-semibold tracking-tight sm:text-4xl">{code}</h1>
            <Badge variant="info">{hostView ? phaseName(hostView) : (lobby?.phase ?? "lobby")}</Badge>
            <Badge variant="neutral">{getScript(hostView?.settings.scriptId ?? lobby?.settings.scriptId).name}</Badge>
            {designatedHostName && (
              <Badge variant="neutral">
                <Crown size={12} weight="fill" aria-hidden />
                Mobile host: {designatedHostName}
              </Badge>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2 sm:gap-3">
          {hostView && hostView.timer.kind !== "none" && (
            <div className="text-right">
              <div className="text-xs capitalize text-kumo-subtle sm:text-sm">{hostView.timer.kind}</div>
              <div className="timer-xl">{formatMs(remainingMs)}</div>
            </div>
          )}
          {hostView && hostView.phase !== "lobby" && (
            <Button
              className="mobile-header-btn"
              variant={showHostControls ? "primary" : "secondary"}
              size="sm"
              aria-pressed={showHostControls}
              onClick={() => setHostPanelOverride(!showHostControls)}
            >
              <Crown size={18} weight={showHostControls ? "fill" : "regular"} aria-hidden />
              Host
            </Button>
          )}
          <Button
            className="mobile-header-btn"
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
              className="mobile-header-btn"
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
            </LayerCard.Primary>
          </LayerCard>
        </div>
      )}

      {hostView && hostView.phase !== "lobby" && (
        <HostGame
          code={code}
          hostToken={hostToken}
          view={hostView}
          designatedHostId={designatedHostId}
          showHostControls={showHostControls}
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
  designatedHostId,
  showHostControls,
  onSetDesignatedHost,
  onPayload,
  onError,
}: {
  code: string;
  hostToken: string;
  view: HostView;
  designatedHostId: string | null;
  showHostControls: boolean;
  onSetDesignatedHost: (playerId: string | null) => Promise<void>;
  onPayload: (payload: RoomPayload) => void;
  onError: (error: unknown) => void;
}) {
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

  return (
    <div className="host-game-grid">
      <ActionToast announcement={view.lastAnnouncement} seats={view.seats} />
      <section className="rounded-3xl border border-kumo-line bg-kumo-base p-3 sm:p-4">
        {view.phase === "gameover" ? (
          <div className="mb-3">
            <GameOverBanner
              winner={view.winner}
              winReason={view.winReason}
              seats={view.seats}
              grimoire={view.grimoire}
              showRoster={false}
              newGameVoteCount={view.newGameVoteCount}
              newGameVoteThreshold={view.newGameVoteThreshold}
              onRestart={() => void act({ type: "restartGame" }).catch(() => undefined)}
              onLobby={() => void act({ type: "playAgain" }).catch(() => undefined)}
            />
          </div>
        ) : (
          <div className="mb-3 text-center">
            <div className="phase-banner-row">
              {view.phase === "night" && (
                <img src="/ui/moon-night.webp" alt="" className="phase-emblem" aria-hidden="true" />
              )}
              {view.phase === "dawn" && (
                <img src="/ui/dawn-sun.svg" alt="" className="phase-emblem" aria-hidden="true" />
              )}
              <div className="phase-banner">{phaseLabel}</div>
            </div>
            {view.phase === "dawn" && view.dawnMessage && (
              <div className="mt-1.5 text-xl font-semibold sm:text-2xl">
                <ColoredText text={view.dawnMessage} seats={view.seats} />
              </div>
            )}
            {view.lastSlayerShot && view.phase !== "night" && (
              <div className={`slayer-banner ${view.lastSlayerShot.hit ? "is-hit" : "is-miss"}`}>
                <Crosshair size={16} weight="bold" aria-hidden />
                <span>
                  <ColoredText text={view.lastSlayerShot.shooterName} seats={view.seats} /> claimed Slayer on{" "}
                  <ColoredText text={view.lastSlayerShot.targetName} seats={view.seats} /> —{" "}
                  {view.lastSlayerShot.hit ? `${view.lastSlayerShot.targetName} died!` : "nothing happened"}
                </span>
              </div>
            )}
            {view.currentNomination && (
              <div className="mt-1.5 text-xl font-semibold sm:text-2xl">
                <ColoredText text={view.currentNomination.nominatorName} seats={view.seats} /> nominates{" "}
                <ColoredText text={view.currentNomination.nomineeName} seats={view.seats} />
                <div className="text-base text-kumo-subtle sm:text-lg">
                  {view.currentNomination.yesCount} yes · {view.currentNomination.noCount} no · need {view.voteThreshold}
                </div>
              </div>
            )}
            {view.onBlock && !view.currentNomination && (
              <div className="mt-1.5 text-lg sm:text-xl">On the block: <ColoredText text={view.onBlock.name} seats={view.seats} /> ({view.onBlock.votes})</div>
            )}
            {(view.phase === "discussion" || (view.phase === "nominations" && !view.currentNomination)) &&
              view.skipCount > 0 && (
                <div className="mt-1 text-sm text-kumo-subtle">
                  {view.skipCount} / {view.skipThreshold} players ready to{" "}
                  {view.phase === "discussion" ? "start nominations" : "end day"}
                </div>
              )}
            {view.executionMessage && view.phase !== "night" && view.phase !== "dawn" && (
              <div className="mt-1.5 text-xl font-semibold sm:text-2xl">
                <ColoredText text={view.executionMessage} seats={view.seats} />
              </div>
            )}
          </div>
        )}
        {view.phase === "night" && <ReadyStatus seats={view.seats} round={view.nightRound} showNames={false} />}
        <TownSquare
          seats={view.seats}
          highlightId={view.currentNomination?.nomineeId ?? view.lastSlayerShot?.targetId}
        />
      </section>
      <aside className="flex flex-col gap-3">
        {showHostControls && (
          <LayerCard>
            <LayerCard.Secondary>Host controls</LayerCard.Secondary>
            <LayerCard.Primary>
              <HostGameControls view={view} onAction={act} />
            </LayerCard.Primary>
          </LayerCard>
        )}
        <LayerCard>
          <LayerCard.Secondary>Town log · {view.publicLog.length}</LayerCard.Secondary>
          <LayerCard.Primary>
            <EventLog entries={view.publicLog} seats={view.seats} />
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
        {showHostControls && (
          <Collapsible.Root>
            <Collapsible.DefaultTrigger>Players &amp; mobile host</Collapsible.DefaultTrigger>
            <Collapsible.DefaultPanel>
              <p className="mb-2 text-xs text-kumo-subtle">
                Tap the crown to let a player run host controls from their phone (without seeing secret roles).
              </p>
              <HostPlayerManager
                seats={view.seats}
                designatedHostId={designatedHostId}
                onRename={(playerId, name) => act({ type: "renamePlayer", playerId, name })}
                onSetDesignatedHost={onSetDesignatedHost}
              />
            </Collapsible.DefaultPanel>
          </Collapsible.Root>
        )}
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

import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button, Input, LayerCard } from "@fldr/ui";
import { fetchRoom, joinRoom } from "@/lib/api";
import { loadPlayer, savePlayer } from "@/lib/session";

function isJoinablePhase(phase: string | null) {
  return phase === "lobby" || phase === "gameover";
}

export default function JoinPage() {
  const { code = "" } = useParams();
  const roomCode = code.toUpperCase();
  const navigate = useNavigate();
  const saved = loadPlayer(roomCode);
  const [name, setName] = useState(() => saved?.name ?? "");
  const [lobbyName, setLobbyName] = useState<string | null>(null);
  const [phase, setPhase] = useState<string | null>(null);
  const [allowTravellers, setAllowTravellers] = useState(true);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"player" | "spectator" | "traveller" | null>(null);
  const [lateMode, setLateMode] = useState<"choose" | "spectator" | "traveller">("choose");

  useEffect(() => {
    const next = loadPlayer(roomCode)?.name;
    if (next) setName(next);
  }, [roomCode]);

  useEffect(() => {
    if (roomCode.length !== 4) return;
    let active = true;

    const refresh = () => {
      void fetchRoom(roomCode, {})
        .then((payload) => {
          if (!active) return;
          setLobbyName(payload.lobby?.name ?? null);
          setPhase(payload.lobby?.phase ?? null);
          setAllowTravellers(payload.lobby?.settings.allowTravellers !== false);
          setRoomError(null);
          setLoaded(true);
        })
        .catch((err) => {
          if (!active) return;
          setRoomError(err instanceof Error ? err.message : "Could not load room");
          setLoaded(true);
        });
    };

    refresh();
    const poll = window.setInterval(refresh, 2000);
    return () => {
      active = false;
      window.clearInterval(poll);
    };
  }, [roomCode]);

  const join = async (kind: "player" | "spectator" | "traveller") => {
    const trimmed = name.trim().slice(0, 20);
    if (kind !== "spectator" && !trimmed) return;
    setBusy(kind);
    setError(null);
    try {
      const existing = loadPlayer(roomCode);
      const joined = await joinRoom(roomCode, trimmed, existing?.token, kind);
      savePlayer({
        code: roomCode,
        token: joined.token,
        playerId: joined.playerId,
        name: trimmed || joined.lobby.seats.find((s) => s.id === joined.playerId)?.name || "Spectator",
        kind: joined.kind,
      });
      navigate(`/play/${roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join");
    } finally {
      setBusy(null);
    }
  };

  const gameInProgress = loaded && phase !== null && !isJoinablePhase(phase);
  const canReconnect = Boolean(saved?.token);
  const showJoinForm = loaded && !roomError && (!gameInProgress || canReconnect);
  const showLateJoin = loaded && !roomError && gameInProgress && !canReconnect;

  return (
    <main className="page-shell page-shell-narrow flex min-h-dvh flex-col justify-center gap-4">
      <div className="join-hero">
        <img src="/ui/hero-banner.webp" alt="" className="join-hero-img" aria-hidden="true" />
        <div className="join-hero-scrim" aria-hidden="true" />
        <div className="join-hero-content">
          <p className="join-hero-eyebrow">{lobbyName ? `Joining ${lobbyName}` : "Joining Town Square"}</p>
          <h1 className="join-hero-code">{roomCode}</h1>
        </div>
      </div>
      <LayerCard>
        <LayerCard.Primary>
          {!loaded ? (
            <p className="join-status">Checking this room…</p>
          ) : roomError ? (
            <div className="join-blocked">
              <p className="join-blocked-title">Couldn’t open this room</p>
              <p className="join-blocked-copy">{roomError}</p>
            </div>
          ) : showLateJoin ? (
            <div className="join-late">
              <p className="join-blocked-title">This game is already underway</p>
              <p className="join-blocked-copy">
                Watch the town live, or take a Traveller seat if the host is allowing late arrivals.
              </p>
              {lateMode === "choose" ? (
                <div className="join-late-actions">
                  <Button
                    type="button"
                    className="mobile-cta-btn w-full"
                    variant="primary"
                    size="lg"
                    onClick={() => setLateMode("spectator")}
                  >
                    Watch as Spectator
                  </Button>
                  <Button
                    type="button"
                    className="mobile-action-btn w-full"
                    variant="secondary"
                    size="lg"
                    disabled={!allowTravellers}
                    onClick={() => setLateMode("traveller")}
                  >
                    Join as Traveller
                  </Button>
                  {!allowTravellers && (
                    <p className="join-status">The host has closed Traveller joins for this game.</p>
                  )}
                </div>
              ) : (
                <form
                  className="flex flex-col gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void join(lateMode);
                  }}
                >
                  <Input
                    label={lateMode === "spectator" ? "Display name (optional)" : "Your name"}
                    value={name}
                    maxLength={20}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={lateMode === "spectator" ? "Spectator" : "Ada"}
                    autoComplete="nickname"
                  />
                  <Button
                    type="submit"
                    className="mobile-cta-btn w-full"
                    variant="primary"
                    size="lg"
                    loading={busy === lateMode}
                    disabled={lateMode === "traveller" && !name.trim()}
                  >
                    {lateMode === "spectator" ? "Start watching" : "Join as Traveller"}
                  </Button>
                  <Button
                    type="button"
                    className="mobile-action-btn w-full"
                    variant="outline"
                    size="lg"
                    onClick={() => setLateMode("choose")}
                  >
                    Back
                  </Button>
                  {error && <p className="text-kumo-danger">{error}</p>}
                </form>
              )}
            </div>
          ) : showJoinForm ? (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void join(saved?.kind === "spectator" && gameInProgress ? "spectator" : "player");
              }}
            >
              {gameInProgress && canReconnect && (
                <p className="join-status">
                  {saved?.kind === "spectator"
                    ? "This game is already in progress. Rejoin as a spectator."
                    : "This game is already in progress. Rejoin with your saved seat."}
                </p>
              )}
              <Input
                label="Your name"
                value={name}
                maxLength={20}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ada"
                autoComplete="nickname"
              />
              <Button
                type="submit"
                className="mobile-cta-btn w-full"
                variant="primary"
                size="lg"
                loading={busy !== null}
                disabled={!name.trim()}
              >
                {gameInProgress && canReconnect ? "Rejoin" : "Take a seat"}
              </Button>
              {error && <p className="text-kumo-danger">{error}</p>}
            </form>
          ) : null}
        </LayerCard.Primary>
      </LayerCard>
      <div className="text-center text-sm">
        <Link to="/" className="text-kumo-subtle underline">
          Back to home
        </Link>
      </div>
    </main>
  );
}

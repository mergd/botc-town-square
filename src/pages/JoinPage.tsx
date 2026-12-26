import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button, Input, LayerCard } from "@fldr/ui";
import { fetchRoom, joinRoom } from "@/lib/api";
import { loadPlayer, savePlayer } from "@/lib/session";

export default function JoinPage() {
  const { code = "" } = useParams();
  const roomCode = code.toUpperCase();
  const navigate = useNavigate();
  const [name, setName] = useState(() => loadPlayer(roomCode)?.name ?? "");
  const [lobbyName, setLobbyName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const saved = loadPlayer(roomCode)?.name;
    if (saved) setName(saved);
  }, [roomCode]);

  useEffect(() => {
    if (roomCode.length !== 4) return;
    let active = true;
    void fetchRoom(roomCode, {})
      .then((payload) => {
        if (active) setLobbyName(payload.lobby?.name ?? null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [roomCode]);

  const join = async () => {
    const trimmed = name.trim().slice(0, 20);
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      const existing = loadPlayer(roomCode);
      const joined = await joinRoom(roomCode, trimmed, existing?.token);
      savePlayer({
        code: roomCode,
        token: joined.token,
        playerId: joined.playerId,
        name: trimmed,
      });
      navigate(`/play/${roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join");
    } finally {
      setBusy(false);
    }
  };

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
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void join();
            }}
          >
            <Input
              label="Your name"
              value={name}
              maxLength={20}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ada"
              autoComplete="nickname"
            />
            <Button type="submit" className="mobile-cta-btn w-full" variant="primary" size="lg" loading={busy} disabled={!name.trim()}>
              Take a seat
            </Button>
            {error && <p className="text-kumo-danger">{error}</p>}
          </form>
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

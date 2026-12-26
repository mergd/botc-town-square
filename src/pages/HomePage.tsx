import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Input, LayerCard } from "@fldr/ui";
import { createRoom, joinRoom } from "@/lib/api";
import { loadPlayer, saveHost, savePlayer } from "@/lib/session";

export default function HomePage() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const host = async () => {
    setCreating(true);
    setError(null);
    try {
      const room = await createRoom();
      saveHost({ code: room.code, hostToken: room.hostToken });
      navigate(`/host/${room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create a room");
    } finally {
      setCreating(false);
    }
  };

  const join = async () => {
    const trimmedName = name.trim().slice(0, 20);
    if (code.length !== 4 || !trimmedName) return;
    setJoining(true);
    setError(null);
    try {
      const roomCode = code.trim().toUpperCase();
      const existing = loadPlayer(roomCode);
      const joined = await joinRoom(roomCode, trimmedName, existing?.token);
      savePlayer({
        code: roomCode,
        token: joined.token,
        playerId: joined.playerId,
        name: trimmedName,
      });
      navigate(`/play/${roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join");
    } finally {
      setJoining(false);
    }
  };

  return (
    <main className="page-shell flex min-h-dvh flex-col justify-center gap-5 py-6">
      <section className="home-hero">
        <img src="/ui/hero-banner.webp" alt="" className="home-hero-img" aria-hidden="true" />
        <div className="home-hero-scrim" aria-hidden="true" />
        <div className="home-hero-content">
          <p className="home-hero-eyebrow">
            Automated Storyteller · Trouble Brewing · Bad Moon Rising · Sects &amp; Violets
          </p>
          <h1 className="home-hero-title">Town Square</h1>
          <p className="home-hero-sub">
            Host on a shared screen. Friends join from their phones or laptops. Nights, votes, and wins run themselves.
          </p>
        </div>
      </section>
      <div className="grid gap-3.5 md:grid-cols-2">
        <LayerCard>
          <LayerCard.Secondary>Host a game</LayerCard.Secondary>
          <LayerCard.Primary>
            <p className="mb-4 text-kumo-subtle">
              Put this screen on a TV or Discord share. You get the room code, QR, and Town Square.
            </p>
            <Button
              className="mobile-cta-btn w-full sm:w-auto"
              variant="primary"
              size="lg"
              loading={creating}
              disabled={joining}
              onClick={() => void host()}
            >
              Create room
            </Button>
          </LayerCard.Primary>
        </LayerCard>
        <LayerCard>
          <LayerCard.Secondary>Join a room</LayerCard.Secondary>
          <LayerCard.Primary>
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void join();
              }}
            >
              <Input
                label="Room code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))}
                autoCapitalize="characters"
                autoComplete="off"
                inputMode="text"
                placeholder="ABCD"
              />
              <Input
                label="Your name"
                value={name}
                maxLength={20}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ada"
              />
              <Button
                type="submit"
                className="mobile-cta-btn w-full"
                size="lg"
                loading={joining}
                disabled={creating || code.length !== 4 || !name.trim()}
              >
                Join
              </Button>
            </form>
          </LayerCard.Primary>
        </LayerCard>
      </div>
      {error && <p className="text-kumo-danger">{error}</p>}
    </main>
  );
}

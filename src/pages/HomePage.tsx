import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Play, SignIn } from "@phosphor-icons/react";
import { Button, Input } from "@fldr/ui";
import { createRoom, joinRoom } from "@/lib/api";
import { loadPlayer, saveHost, savePlayer } from "@/lib/session";

const SCRIPTS_LABEL = ["Trouble Brewing", "Bad Moon Rising", "Sects & Violets"];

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
    <main className="home-stage">
      <img src="/ui/hero-banner.webp" alt="" className="home-stage-bg" aria-hidden="true" />
      <div className="home-stage-scrim" aria-hidden="true" />

      <div className="home-stage-grid">
        <section className="home-stage-lead">
          <h1 className="home-stage-title">
            <img
              src="/ui/town-square-wordmark.webp"
              alt="Town Square"
              className="home-stage-wordmark"
            />
          </h1>
          <p className="home-stage-sub">
            Host Blood on the Clocktower on a shared screen. Friends join from their phones — nights, votes, and wins run themselves.
          </p>

          <div className="home-stage-host">
            <Button
              className="mobile-cta-btn home-host-btn"
              variant="primary"
              size="lg"
              loading={creating}
              disabled={joining}
              onClick={() => void host()}
            >
              <Play size={18} weight="fill" aria-hidden />
              Host a game
            </Button>
            <span className="home-host-hint">5–15 players · TV or Discord share</span>
          </div>

          <ul className="home-script-list" aria-label="Included scripts">
            {SCRIPTS_LABEL.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
        </section>

        <section className="home-join-panel" aria-label="Join a room">
          <div className="home-join-head">
            <h2 className="home-join-title">Join a room</h2>
            <p className="home-join-sub">Enter the 4-letter code from the host screen.</p>
          </div>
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
              <SignIn size={18} weight="bold" aria-hidden />
              Join
            </Button>
          </form>
          {error && <p className="mt-2 text-sm text-kumo-danger">{error}</p>}
        </section>
      </div>
    </main>
  );
}

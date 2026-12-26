import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@fldr/ui";
import { createRoom } from "@/lib/api";
import { saveHost } from "@/lib/session";

export default function HostIndexPage() {
  const navigate = useNavigate();
  const started = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const openRoom = () => {
    setError(null);
    void createRoom()
      .then((room) => {
        saveHost({ code: room.code, hostToken: room.hostToken });
        navigate(`/host/${room.code}`, { replace: true });
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Could not create a room");
      });
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    openRoom();
  }, []);

  if (error) {
    return (
      <main className="page-shell grid min-h-dvh place-items-center text-center">
        <div className="flex flex-col items-center gap-3">
          <p className="text-kumo-danger">{error}</p>
          <div className="flex gap-2">
            <Button variant="primary" onClick={openRoom}>
              Try again
            </Button>
            <Link to="/">
              <Button variant="secondary">Home</Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return <main className="page-shell grid min-h-dvh place-items-center">Opening a Town Square…</main>;
}

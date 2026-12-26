import { useEffect, useRef, useState } from "react";
import { ArrowsClockwise, X } from "@phosphor-icons/react";
import { Button } from "@fldr/ui";

const POLL_MS = 20_000;
const RELOAD_GUARD_KEY = "ts:auto-reload-version";

function isTypingInInput(): boolean {
  const el = document.activeElement;
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
}

export function UpdateToast() {
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const dismissedVersion = useRef<string | null>(null);

  useEffect(() => {
    if (!import.meta.env.PROD || typeof __APP_VERSION__ !== "string") return;
    let active = true;

    const triggerReload = (latest: string) => {
      try {
        if (sessionStorage.getItem(RELOAD_GUARD_KEY) === latest) {
          // Already attempted auto-reload for this version; fall back to manual banner to avoid a loop.
          setAvailableVersion(latest);
          return;
        }
        sessionStorage.setItem(RELOAD_GUARD_KEY, latest);
      } catch {
        // Ignore storage restrictions
      }
      window.location.reload();
    };

    const check = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch(`/api/version?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string };
        const latest = data.version?.trim();
        if (
          !active ||
          !latest ||
          latest === __APP_VERSION__ ||
          latest === dismissedVersion.current
        ) {
          return;
        }
        if (isTypingInInput()) {
          // Wait until user finishes typing rather than interrupting mid-input
          setAvailableVersion(latest);
          return;
        }
        triggerReload(latest);
      } catch {
        // Ignore transient offline/network errors
      }
    };

    void check();
    const interval = window.setInterval(() => void check(), POLL_MS);
    const onFocus = () => void check();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void check();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  if (!availableVersion) return null;

  return (
    <div className="update-toast" role="status" aria-live="polite">
      <div className="update-toast-text">
        <strong>Update available</strong>
        <span>Reload for the latest version.</span>
      </div>
      <div className="update-toast-actions">
        <Button size="sm" variant="primary" onClick={() => window.location.reload()}>
          <ArrowsClockwise size={15} weight="bold" aria-hidden />
          Reload
        </Button>
        <Button
          size="sm"
          variant="secondary"
          aria-label="Dismiss update notice"
          onClick={() => {
            dismissedVersion.current = availableVersion;
            setAvailableVersion(null);
          }}
        >
          <X size={15} />
        </Button>
      </div>
    </div>
  );
}

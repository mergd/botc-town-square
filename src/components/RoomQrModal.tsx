import { useEffect, useState } from "react";
import { QrCode, X } from "@phosphor-icons/react";
import { ClipboardText } from "@fldr/ui";
import { fetchQr } from "@/lib/api";

export function RoomQrModal({
  code,
  lobbyName,
  onClose,
}: {
  code: string;
  lobbyName?: string | null;
  onClose: () => void;
}) {
  const [qr, setQr] = useState<string | null>(null);
  const joinUrl =
    typeof window !== "undefined" ? `${window.location.origin}/join/${code}` : `/join/${code}`;

  useEffect(() => {
    let active = true;
    void fetchQr(joinUrl)
      .then((res) => {
        if (active) setQr(res.dataUrl);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [joinUrl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="onboard-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={onClose}
    >
      <div className="onboard-modal text-center" onClick={(e) => e.stopPropagation()}>
        <div className="onboard-head">
          <div className="onboard-title-row">
            <QrCode size={18} weight="bold" aria-hidden />
            <h2 id="qr-modal-title" className="onboard-title">
              {lobbyName ? `${lobbyName} · ${code}` : `Room ${code}`}
            </h2>
          </div>
          <button
            type="button"
            className="slayer-panel-close"
            aria-label="Close QR code"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-xs text-kumo-subtle">Have a friend scan this to join directly.</p>

        {qr ? (
          <img src={qr} alt={`QR code to join room ${code}`} className="qr-box" />
        ) : (
          <div className="qr-box grid aspect-square place-items-center text-xs text-kumo-subtle">
            Loading QR…
          </div>
        )}

        <ClipboardText text={joinUrl} />
      </div>
    </div>
  );
}

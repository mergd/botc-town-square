import { useEffect, useId, useState } from "react";
import { X } from "@phosphor-icons/react";
import type { PublicSeat, PublicView } from "@/engine/types";

type Nomination = NonNullable<PublicView["currentNomination"]>;

export function VoteBreakdown({
  nomination,
  voteThreshold,
  seats,
  selfId,
  summary,
}: {
  nomination: Nomination;
  voteThreshold: number;
  seats: PublicSeat[];
  selfId?: string | null;
  summary?: string;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const seatById = new Map(seats.map((seat) => [seat.id, seat]));
  const yesVotes = nomination.votes.filter((vote) => vote.yes === true);
  const noVotes = nomination.votes.filter((vote) => vote.yes === false);
  const pendingVotes = nomination.votes.filter((vote) => {
    if (vote.yes !== null) return false;
    const seat = seatById.get(vote.playerId);
    return Boolean(seat && (seat.alive || seat.ghostVoteAvailable));
  });
  const label = summary ?? `${nomination.yesCount} yes (need ${voteThreshold})`;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [nomination.nomineeId, nomination.nominatorId]);

  return (
    <>
      <button
        type="button"
        className="vote-summary-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
      {open && (
        <div className="vote-tray-root">
          <button
            type="button"
            className="vote-tray-backdrop"
            aria-label="Close vote breakdown"
            onClick={() => setOpen(false)}
          />
          <div
            className="vote-tray"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <div className="vote-tray-head">
              <div>
                <p className="vote-tray-kicker">Vote breakdown</p>
                <h2 id={titleId} className="vote-tray-title">
                  {nomination.nominatorName} nominates {nomination.nomineeName}
                </h2>
                <p className="vote-tray-sub">
                  {nomination.yesCount} yes · {nomination.noCount} no · need {voteThreshold}
                </p>
              </div>
              <button
                type="button"
                className="vote-tray-close"
                aria-label="Close"
                onClick={() => setOpen(false)}
              >
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="vote-tray-body">
              <VoteGroup title="Yes (For)" votes={yesVotes} selfId={selfId} tone="yes" />
              <VoteGroup title="No (Against)" votes={noVotes} selfId={selfId} tone="no" />
              {pendingVotes.length > 0 && (
                <VoteGroup title="Not voted yet" votes={pendingVotes} selfId={selfId} tone="pending" />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function VoteGroup({
  title,
  votes,
  selfId,
  tone,
}: {
  title: string;
  votes: { playerId: string; name: string; yes: boolean | null }[];
  selfId?: string | null;
  tone: "yes" | "no" | "pending";
}) {
  return (
    <section className={`vote-tray-group is-${tone}`}>
      <header className="vote-tray-group-head">
        <span>{title}</span>
        <span>{votes.length}</span>
      </header>
      {votes.length === 0 ? (
        <p className="vote-tray-empty">None yet</p>
      ) : (
        <ul className="vote-tray-list">
          {votes.map((vote) => (
            <li key={vote.playerId}>
              {vote.name}
              {selfId === vote.playerId ? " (you)" : ""}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

import { votePosition } from "@/components/VoteHand";
import { Link } from "react-router-dom";
import { clearPlayer } from "@/lib/session";
import { Eye } from "@phosphor-icons/react";
import { Badge, Button } from "@fldr/ui";
import { ActionToast } from "@/components/ActionToast";
import { DawnBanner } from "@/components/DawnBanner";
import { GameTimer } from "@/components/GameTimer";
import { JournalFeed } from "@/components/JournalFeed";
import { NightCountdown } from "@/components/NightCountdown";
import { PhaseDial } from "@/components/PhaseDial";
import { ScriptList } from "@/components/ScriptSheet";
import { StandingsBoard } from "@/components/StandingsBoard";
import { TownBoard } from "@/components/TownBoard";
import { VoteBreakdown } from "@/components/VoteBreakdown";
import { ColoredText } from "@/components/ColoredText";
import type { LobbySnapshot } from "@/lib/api";
import type { SpectatorView } from "@/engine/types";

export function SpectatorBoard({
  code,
  lobby,
  view,
  remainingMs,
  isDesktop,
  tab,
  onTab,
}: {
  code: string;
  lobby: LobbySnapshot | null;
  view: SpectatorView;
  remainingMs: number | null;
  isDesktop: boolean;
  tab: "table" | "journal" | "script";
  onTab: (tab: "table" | "journal" | "script") => void;
}) {
  const inLobby = view.phase === "lobby" || lobby?.phase === "lobby";
  const tabs = isDesktop ? (["journal", "script"] as const) : (["table", "journal", "script"] as const);
  const activeTab = isDesktop && tab === "table" ? "journal" : tab;

  const tableEl = (
    <div className={isDesktop ? "py-1" : "py-2"}>
      <div className="mb-1 text-center">
        <PhaseDial
          phase={view.phase}
          nightNumber={view.nightNumber}
          dayNumber={view.dayNumber}
          size={isDesktop ? "lg" : "sm"}
          cycleId={view.startedAt}
        />
      </div>
      {view.phase === "night" && (
        <NightCountdown remainingMs={remainingMs} totalSeconds={view.settings.nightSeconds ?? 20} />
      )}
      <TownBoard
        seats={view.seats}
        vote={votePosition(view.currentNomination, remainingMs)}
        highlightId={view.currentNomination?.nomineeId ?? view.currentExile?.travellerId}
      />
      {view.currentNomination && (
        <div className="vote-summary-line">
          <strong>{view.currentNomination.nominatorName}</strong> nominates{" "}
          <strong>{view.currentNomination.nomineeName}</strong>
          <span aria-hidden> · </span>
          <VoteBreakdown
            nomination={view.currentNomination}
            voteThreshold={view.voteThreshold}
            seats={view.seats}
          />
        </div>
      )}
      {view.currentExile && (
        <p className="phase-note">
          Exile vote: {view.currentExile.yesCount} yes · need {view.currentExile.threshold} to exile{" "}
          {view.currentExile.travellerName}
        </p>
      )}
      {view.onBlock && !view.currentNomination && (
        <p className="phase-note">
          On the block: <ColoredText text={view.onBlock.name} seats={view.seats} /> ({view.onBlock.votes} votes)
        </p>
      )}
      {(view.phase === "dawn" ? view.dawnMessage : view.executionMessage) && view.phase !== "night" && (
        <p className="phase-note">
          <ColoredText
            text={(view.phase === "dawn" ? view.dawnMessage : view.executionMessage) ?? ""}
            seats={view.seats}
          />
        </p>
      )}
    </div>
  );

  return (
    <>
      <header className="flex items-center justify-between gap-3 py-1">
        <div className="min-w-0">
          <p className="text-sm text-kumo-subtle">{lobby?.name ? `${lobby.name} · ${code}` : code}</p>
          <div className="flex items-center gap-1.5">
            <span className="truncate font-semibold">{view.spectatorName}</span>
            <Badge variant="info">
              <Eye size={12} weight="fill" aria-hidden />
              Spectating
            </Badge>
          </div>
        </div>
      </header>

      {view.timer.kind !== "none" && (
        <GameTimer kind={view.timer.kind} remainingMs={remainingMs} paused={view.timer.paused} />
      )}

      {inLobby ? (
        <div className="flex flex-col gap-3 py-2">
          <p className="join-status">The room is back in the lobby. You can take a seat for the next game.</p>
          <Link to={`/join/${code}`} onClick={() => clearPlayer(code)}>
            <Button className="mobile-cta-btn w-full" variant="primary" size="lg">
              Join next game
            </Button>
          </Link>
          <StandingsBoard standings={lobby?.standings ?? []} selfName={view.spectatorName} />
        </div>
      ) : (
        <>
          <ActionToast announcement={view.lastAnnouncement} seats={view.seats} />
          {view.phase === "dawn" && <DawnBanner nightNumber={view.nightNumber} cycleId={view.startedAt} />}
          {isDesktop ? (
            <div className="play-desktop-grid">
              <section className="play-stage-col play-stage-card">{tableEl}</section>
              <aside className="play-rail-col">
                <div className="play-rail-tabs">
                  <div
                    className="tab-row"
                    style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
                    role="tablist"
                  >
                    {tabs.map((key) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === key}
                        className={activeTab === key ? "tab is-active" : "tab"}
                        onClick={() => onTab(key)}
                      >
                        {key === "journal" ? "Journal" : "Script"}
                      </button>
                    ))}
                  </div>
                  {activeTab === "journal" && (
                    <div className="py-2">
                      <JournalFeed entries={view.journal} seats={view.seats} emptyLabel="No public events yet." />
                    </div>
                  )}
                  {activeTab === "script" && (
                    <div className="py-2">
                      <ScriptList scriptId={view.settings.scriptId ?? lobby?.settings.scriptId} />
                    </div>
                  )}
                </div>
                <StandingsBoard standings={lobby?.standings ?? []} selfName={view.spectatorName} />
              </aside>
            </div>
          ) : (
            <>
              <div
                className="tab-row"
                style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
                role="tablist"
              >
                {tabs.map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === key}
                    className={activeTab === key ? "tab is-active" : "tab"}
                    onClick={() => onTab(key)}
                  >
                    {key === "table" ? "Town" : key === "journal" ? "Journal" : "Script"}
                  </button>
                ))}
              </div>
              <div hidden={activeTab !== "table"}>{tableEl}</div>
              {activeTab === "journal" && (
                <div className="py-2">
                  <JournalFeed entries={view.journal} seats={view.seats} emptyLabel="No public events yet." />
                </div>
              )}
              {activeTab === "script" && (
                <div className="py-2">
                  <ScriptList scriptId={view.settings.scriptId ?? lobby?.settings.scriptId} />
                </div>
              )}
              <StandingsBoard standings={lobby?.standings ?? []} selfName={view.spectatorName} />
            </>
          )}
        </>
      )}
    </>
  );
}

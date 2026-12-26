import { TownBoard } from "@/components/TownBoard";
import type { PublicSeat } from "@/engine/types";

const NAMES = ["Alice", "Bob", "Charlotte", "Dmitri", "Eve", "Frank", "Grace", "Hiro", "Imani"];
const seats: PublicSeat[] = NAMES.map((name, i) => ({
  id: String(i),
  name,
  seat: i,
  alive: i !== 3 && i !== 6,
  connected: i !== 7,
  isBot: false,
  ghostVoteAvailable: i === 3,
  nominatedToday: false,
  beenNominatedToday: false,
  isOnBlock: i === 2,
  currentVote: i === 0 ? true : i === 1 ? false : null,
  ready: false,
  revealedRole: null,
  revealedRoleName: null,
  revealedAlignment: null,
  isTraveller: false,
  exiled: false,
}));

export default function PreviewPage() {
  return (
    <main className="page-shell">
      <TownBoard seats={seats} selfId="0" showReady />
    </main>
  );
}

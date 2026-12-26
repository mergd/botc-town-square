// 15 distinct, dark-background-friendly hues for up to 15 Trouble Brewing seats.
const SEAT_PALETTE = [
  { fg: "#fbbf24", bg: "rgba(251, 191, 36, 0.16)", border: "rgba(251, 191, 36, 0.52)" }, // Amber
  { fg: "#38bdf8", bg: "rgba(56, 189, 248, 0.16)", border: "rgba(56, 189, 248, 0.52)" }, // Sky
  { fg: "#34d399", bg: "rgba(52, 211, 153, 0.16)", border: "rgba(52, 211, 153, 0.52)" }, // Emerald
  { fg: "#fb7185", bg: "rgba(251, 113, 133, 0.16)", border: "rgba(251, 113, 133, 0.52)" }, // Rose
  { fg: "#c084fc", bg: "rgba(192, 132, 252, 0.16)", border: "rgba(192, 132, 252, 0.52)" }, // Orchid
  { fg: "#fb923c", bg: "rgba(251, 146, 60, 0.16)", border: "rgba(251, 146, 60, 0.52)" }, // Tangerine
  { fg: "#2dd4bf", bg: "rgba(45, 212, 191, 0.16)", border: "rgba(45, 212, 191, 0.52)" }, // Teal
  { fg: "#f472b6", bg: "rgba(244, 114, 182, 0.16)", border: "rgba(244, 114, 182, 0.52)" }, // Pink
  { fg: "#a3e635", bg: "rgba(163, 230, 53, 0.16)", border: "rgba(163, 230, 53, 0.52)" }, // Lime
  { fg: "#818cf8", bg: "rgba(129, 140, 248, 0.16)", border: "rgba(129, 140, 248, 0.52)" }, // Indigo
  { fg: "#22d3ee", bg: "rgba(34, 211, 238, 0.16)", border: "rgba(34, 211, 238, 0.52)" }, // Cyan
  { fg: "#facc15", bg: "rgba(250, 204, 21, 0.16)", border: "rgba(250, 204, 21, 0.52)" }, // Gold
  { fg: "#f87171", bg: "rgba(248, 113, 113, 0.16)", border: "rgba(248, 113, 113, 0.52)" }, // Coral
  { fg: "#4ade80", bg: "rgba(74, 222, 128, 0.16)", border: "rgba(74, 222, 128, 0.52)" }, // Mint
  { fg: "#e879f9", bg: "rgba(232, 121, 249, 0.16)", border: "rgba(232, 121, 249, 0.52)" }, // Fuchsia
] as const;

export interface PlayerColor {
  fg: string;
  bg: string;
  border: string;
}

export function seatColor(seatIndex: number): PlayerColor {
  const safe = ((seatIndex % SEAT_PALETTE.length) + SEAT_PALETTE.length) % SEAT_PALETTE.length;
  return SEAT_PALETTE[safe]!;
}

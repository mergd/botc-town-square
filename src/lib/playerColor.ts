// 15 muted Victorian parlor pigments for up to 15 seats (calm on dark backgrounds).
const SEAT_PALETTE = [
  { fg: "#d4b47c", bg: "rgba(212, 180, 124, 0.12)", border: "rgba(212, 180, 124, 0.36)" }, // Antique Ochre
  { fg: "#93adc4", bg: "rgba(147, 173, 196, 0.12)", border: "rgba(147, 173, 196, 0.36)" }, // Slate Blue
  { fg: "#93b5a1", bg: "rgba(147, 181, 161, 0.12)", border: "rgba(147, 181, 161, 0.36)" }, // Sage
  { fg: "#c99299", bg: "rgba(201, 146, 153, 0.12)", border: "rgba(201, 146, 153, 0.36)" }, // Dusty Rose
  { fg: "#b49ec4", bg: "rgba(180, 158, 196, 0.12)", border: "rgba(180, 158, 196, 0.36)" }, // Plum Mist
  { fg: "#c99e7c", bg: "rgba(201, 158, 124, 0.12)", border: "rgba(201, 158, 124, 0.36)" }, // Terracotta
  { fg: "#8cb3b0", bg: "rgba(140, 179, 176, 0.12)", border: "rgba(140, 179, 176, 0.36)" }, // Verdigris
  { fg: "#c496ae", bg: "rgba(196, 150, 174, 0.12)", border: "rgba(196, 150, 174, 0.36)" }, // Mauve
  { fg: "#aeb88c", bg: "rgba(174, 184, 140, 0.12)", border: "rgba(174, 184, 140, 0.36)" }, // Olive
  { fg: "#9aa3c7", bg: "rgba(154, 163, 199, 0.12)", border: "rgba(154, 163, 199, 0.36)" }, // Dusk Indigo
  { fg: "#8eb0bd", bg: "rgba(142, 176, 189, 0.12)", border: "rgba(142, 176, 189, 0.36)" }, // Pewter Teal
  { fg: "#cbb580", bg: "rgba(203, 181, 128, 0.12)", border: "rgba(203, 181, 128, 0.36)" }, // Brass
  { fg: "#c48d85", bg: "rgba(196, 141, 133, 0.12)", border: "rgba(196, 141, 133, 0.36)" }, // Rust
  { fg: "#98b396", bg: "rgba(152, 179, 150, 0.12)", border: "rgba(152, 179, 150, 0.36)" }, // Moss
  { fg: "#b89ab5", bg: "rgba(184, 154, 181, 0.12)", border: "rgba(184, 154, 181, 0.36)" }, // Heather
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

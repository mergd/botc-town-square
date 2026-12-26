export function designatedHostAfterRemoval(
  remainingSeats: { id: string; isBot?: boolean }[],
  designatedHostId: string | null,
  removedId: string,
): string | null {
  if (designatedHostId !== removedId) return designatedHostId;
  return remainingSeats.find((seat) => !seat.isBot)?.id ?? null;
}

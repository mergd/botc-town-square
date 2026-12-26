const KEY = "town-square-dev";

/** Developer mode: dev builds, or enabled via ?dev=1 (persisted); ?dev=0 disables. */
export function isDevMode(): boolean {
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(window.location.search).get("dev");
  if (q === "1") localStorage.setItem(KEY, "1");
  if (q === "0") localStorage.removeItem(KEY);
  return q !== "0" && (import.meta.env.DEV || localStorage.getItem(KEY) === "1");
}

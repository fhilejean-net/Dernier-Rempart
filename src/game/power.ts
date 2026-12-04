/**
 * G8 — when does the game drop to the cheap rendering path?
 *
 * Hidden tab: stop paying for frames the player cannot see (the loop is
 * already paused; the canvas also stops being resized). Low battery and not
 * charging: render at 75 % pixel ratio so a phone on its last percent can
 * still play instead of thermal-throttling to a crawl.
 */
export function shouldPowerSave(
  batteryLevel: number | null,
  charging: boolean,
  hidden: boolean,
): boolean {
  if (hidden) return true;
  if (batteryLevel === null) return false;
  return batteryLevel <= 0.2 && !charging;
}

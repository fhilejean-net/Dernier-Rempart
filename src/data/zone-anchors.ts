import { HERO_HEIGHT } from './balance';
import { approachLanes, distanceToLanes, gateRadius } from './lanes';

/** Required gap between a zone and the map rim, in world units. */
export const ZONE_MARGIN = 44;

/**
 * Picks two bearings outside the wall, far from every invasion road and from
 * each other. The training ground takes the quietest bearing; the pit takes
 * the next one at least 80° away, so the two zones never share an entrance.
 *
 * Pure data helper: the simulation, the scenery, the rampart posterns and the
 * unit tests all read the same two anchors from here.
 */
export function zoneAnchors(
  size: number,
  keepX: number,
  keepY: number,
  dungeon: number,
): { training: { x: number; y: number; radius: number }; pit: { x: number; y: number; rx: number; ry: number } } {
  const lanes = approachLanes(size, keepX, keepY, dungeon);
  const wall = gateRadius(size, dungeon);
  const trainingRadius = HERO_HEIGHT * 4;
  const pitRx = HERO_HEIGHT * 5;
  const pitRy = HERO_HEIGHT * 3.6;
  const candidates: { angle: number; score: number; x: number; y: number; r: number }[] = [];
  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2;
    const dist = wall + Math.max(trainingRadius, pitRx) + 30;
    const x = keepX + Math.cos(angle) * dist;
    const y = keepY + Math.sin(angle) * dist;
    if (x < pitRx + ZONE_MARGIN || x > size - pitRx - ZONE_MARGIN) continue;
    if (y < pitRy + ZONE_MARGIN || y > size - pitRy - ZONE_MARGIN) continue;
    const laneClear = distanceToLanes(x, y, lanes);
    if (laneClear < HERO_HEIGHT + 12) continue;
    candidates.push({ angle, score: laneClear, x, y, r: dist });
  }
  candidates.sort((a, b) => b.score - a.score);
  const trainingSpot = candidates[0] ?? {
    angle: 0,
    score: 0,
    x: keepX + wall + trainingRadius + 30,
    y: keepY,
    r: wall,
  };
  let pitSpot = candidates.find(
    (spot) => Math.abs(Math.atan2(Math.sin(spot.angle - trainingSpot.angle), Math.cos(spot.angle - trainingSpot.angle))) > (80 * Math.PI) / 180,
  );
  if (!pitSpot) {
    const angle = trainingSpot.angle + Math.PI;
    pitSpot = {
      angle,
      score: 0,
      x: keepX + Math.cos(angle) * (wall + pitRx + 30),
      y: keepY + Math.sin(angle) * (wall + pitRy + 30),
      r: wall,
    };
  }
  const clampSpot = (x: number, y: number, rx: number, ry: number) => ({
    x: Math.max(rx + ZONE_MARGIN, Math.min(size - rx - ZONE_MARGIN, x)),
    y: Math.max(ry + ZONE_MARGIN, Math.min(size - ry - ZONE_MARGIN, y)),
  });
  const tSpot = clampSpot(trainingSpot.x, trainingSpot.y, trainingRadius, trainingRadius);
  const pSpot = clampSpot(pitSpot.x, pitSpot.y, pitRx, pitRy);
  return {
    training: { x: tSpot.x, y: tSpot.y, radius: trainingRadius },
    pit: { x: pSpot.x, y: pSpot.y, rx: pitRx, ry: pitRy },
  };
}

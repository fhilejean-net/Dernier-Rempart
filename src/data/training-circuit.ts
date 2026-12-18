import { HERO_HEIGHT } from './balance';

/**
 * The training ground circuit: three workshops laid out as a triangle in the
 * yard. The hero runs to the lit workshop and holds its drill for a few
 * seconds; three workshops make one lap and one point.
 *
 * Local frame matches the zone art: +Z faces the keep gate, +X is the right
 * side when entering. The same table feeds the simulation, the renderer
 * marker and the unit tests, so the circle the player sees is the circle that
 * counts.
 */
export type TrainingStationId = 'force' | 'endurance' | 'speed';

export interface TrainingStationDef {
  id: TrainingStationId;
  /** Local X in world units (the yard is rotated toward the keep). */
  localX: number;
  /** Local Z in world units. */
  localY: number;
  /** Exercise indices (see `training-poses.ts`) cycled lap after lap. */
  exercises: number[];
}

/** Catch radius of a workshop pad, in world units. */
export const TRAINING_STATION_RADIUS = 36;

export const TRAINING_STATIONS: TrainingStationDef[] = [
  { id: 'force', localX: 1.75 * HERO_HEIGHT, localY: 0.35 * HERO_HEIGHT, exercises: [0, 5] },
  { id: 'endurance', localX: -1.75 * HERO_HEIGHT, localY: 0.35 * HERO_HEIGHT, exercises: [1, 2, 3] },
  { id: 'speed', localX: 0, localY: 1.75 * HERO_HEIGHT, exercises: [4] },
];

/** Pose shown at a workshop during lap `lap` (0-based). */
export function trainingExerciseIndex(station: number, lap: number): number {
  const def = TRAINING_STATIONS[((station % TRAINING_STATIONS.length) + TRAINING_STATIONS.length) % TRAINING_STATIONS.length];
  const safeLap = Math.max(0, Math.floor(lap));
  return def.exercises[safeLap % def.exercises.length] ?? 0;
}

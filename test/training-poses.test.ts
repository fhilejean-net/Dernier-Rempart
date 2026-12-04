import { describe, expect, it } from 'vitest';
import { BONE_NAMES, EXERCISES, EXERCISE_COUNT, exerciseAt, poseDistance, sampleExercisePose } from '../src/render/three/training-poses';

const SAMPLES = 12;
const CYCLE = 4;

function trajectories(): Record<string, [number, number, number]>[][] {
  return EXERCISES.map((def) =>
    Array.from({ length: SAMPLES }, (_, i) => Object.values(sampleExercisePose(EXERCISES.indexOf(def), (i / SAMPLES) * CYCLE))),
  ) as unknown as Record<string, [number, number, number]>[][];
}

describe('F1a — six exercises are structurally distinct', () => {
  it('there are exactly six named drills', () => {
    expect(EXERCISE_COUNT).toBe(6);
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(6);
    expect(EXERCISES.map((e) => e.name.fr)).toEqual([
      'Frappes sur mannequin',
      'Pompes',
      'Squats au rondin',
      'Tractions',
      'Course sur piste',
      'Port de pierre',
    ]);
  });

  it('samples twelve poses per exercise and every pair differs by at least 0.12 H on key bones', () => {
    const frames = EXERCISES.map((_, exercise) =>
      Array.from({ length: SAMPLES }, (_, i) => sampleExercisePose(exercise, (i / SAMPLES) * CYCLE)),
    );
    for (let a = 0; a < frames.length; a++) {
      for (let b = a + 1; b < frames.length; b++) {
        // Compare matched phases, then take the closest pair: even at the most
        // similar instant of the loop the two drills must stand apart.
        let closest = Infinity;
        for (let i = 0; i < SAMPLES; i++) closest = Math.min(closest, poseDistance(frames[a][i], frames[b][i]));
        expect(closest, `${EXERCISES[a].id} vs ${EXERCISES[b].id}`).toBeGreaterThanOrEqual(0.12);
      }
    }
  });

  it('each exercise actually moves over its loop (no frozen pose)', () => {
    for (let exercise = 0; exercise < EXERCISE_COUNT; exercise++) {
      const frames = Array.from({ length: SAMPLES }, (_, i) => sampleExercisePose(exercise, (i / SAMPLES) * CYCLE));
      let span = 0;
      for (let i = 1; i < SAMPLES; i++) span = Math.max(span, poseDistance(frames[0], frames[i]));
      expect(span, EXERCISES[exercise].id).toBeGreaterThan(0.02);
    }
  });

  it('key bones are all present and finite', () => {
    for (let exercise = 0; exercise < EXERCISE_COUNT; exercise++) {
      const pose = sampleExercisePose(exercise, 1.234);
      for (const bone of BONE_NAMES) {
        const p = pose[bone];
        expect(p, bone).toBeTruthy();
        for (const value of p) expect(Number.isFinite(value), `${bone}`).toBe(true);
      }
    }
  });

  it('exerciseAt wraps safely', () => {
    expect(exerciseAt(0).id).toBe('strikes');
    expect(exerciseAt(5).id).toBe('carry');
    expect(exerciseAt(6).id).toBe('strikes');
    expect(exerciseAt(-1).id).toBe('carry');
  });
});

import { describe, expect, it } from 'vitest';
import { WALL_PIER_HALF, angleGap, wallGateCut, wallSpans } from '../src/data/wall-shape';

const TAU = Math.PI * 2;

describe('murs du village — découpe des portes', () => {
  const radius = 320;
  const radiusAt = () => radius;
  const gates = [0.4, 2.2, 4.9];
  const widths = [46, 38, 38];

  it('chaque porte garde une ouverture libre et les murs mordent dans les piliers', () => {
    expect(WALL_PIER_HALF).toBe(6.5);
    for (let i = 0; i < gates.length; i++) {
      const cut = wallGateCut(gates[i], widths[i], radius);
      // Arc cut on each side of the gate axis, measured at the wall radius.
      const reach = Math.sin(cut) * radius;
      const doorHalf = widths[i] - WALL_PIER_HALF;
      expect(reach).toBeGreaterThanOrEqual(doorHalf); // wall reaches the pier
      expect(reach).toBeGreaterThan(doorHalf + 1); // with overlap to hide the joint
      expect(reach).toBeLessThanOrEqual(doorHalf + WALL_PIER_HALF); // never past the pier
    }
  });

  it('les segments ne traversent jamais une porte et couvrent tout le reste du rempart', () => {
    const spans = wallSpans(gates, widths, radiusAt);
    expect(spans).toHaveLength(gates.length);
    for (const gate of gates) {
      for (const span of spans) {
        expect(span.start).toBeLessThanOrEqual(span.end);
        // No span contains the gate axis: test the unwrapped interval.
        for (const shifted of [gate, gate + TAU, gate - TAU]) {
          expect(shifted > span.start + 1e-9 && shifted < span.end - 1e-9).toBe(false);
        }
      }
    }
    // Each span starts exactly at the exit of one gate and stops at the entry
    // of the next: the union of spans plus the gate cuts is the whole circle.
    let covered = 0;
    let gaps = 0;
    const sorted = spans.slice().sort((a, b) => a.start - b.start);
    for (let i = 0; i < sorted.length; i++) {
      const span = sorted[i];
      const next = sorted[(i + 1) % sorted.length];
      const nextStart = i + 1 < sorted.length ? next.start : next.start + TAU;
      covered += span.end - span.start;
      gaps += nextStart - span.end;
      expect(nextStart - span.end).toBeGreaterThan(0);
    }
    expect(covered + gaps).toBeCloseTo(TAU, 9);
    // Every visible stretch of wall is continuous and wide: at least as long
    // as the gap between two gate cuts.
    for (const span of sorted) expect(span.end - span.start).toBeGreaterThan(0.5);
    const expectedGaps = gates.reduce((sum, gate, i) => sum + 2 * wallGateCut(gate, widths[i], radius), 0);
    expect(gaps).toBeCloseTo(expectedGaps, 6);
  });

  it('gère le passage par zéro (porte à cheval sur 2π) sans trou ni doublon', () => {
    const wrapGates = [TAU - 0.15, 0.15, Math.PI];
    const wrapWidths = [46, 38, 38];
    const spans = wallSpans(wrapGates, wrapWidths, radiusAt);
    expect(spans.length).toBeGreaterThanOrEqual(2);
    for (const span of spans) {
      expect(Number.isFinite(span.start)).toBe(true);
      expect(Number.isFinite(span.end)).toBe(true);
      expect(span.end).toBeGreaterThan(span.start);
      expect(angleGap((span.start + span.end) / 2, TAU - 0.15)).toBeGreaterThan(0.1);
      expect(angleGap((span.start + span.end) / 2, 0.15)).toBeGreaterThan(0.1);
    }
    let covered = 0;
    const sorted = spans.slice().sort((a, b) => a.start - b.start);
    for (let i = 0; i < sorted.length; i++) covered += sorted[i].end - sorted[i].start;
    expect(covered).toBeLessThan(TAU);
    expect(covered).toBeGreaterThan(TAU - 1);
  });
});

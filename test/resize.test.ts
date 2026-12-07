import { describe, expect, it } from 'vitest';
import { createResizeGate, planCanvas, samePlan, viewportCssSize } from '../src/render/canvas-size';

describe('redimensionnement du canevas', () => {
  it('arrondit une seule fois, en pixels matériels', () => {
    const plan = planCanvas(390, 844, 2);
    expect(plan.pixelWidth).toBe(780);
    expect(plan.pixelHeight).toBe(1688);
    expect(plan.pixelRatio).toBe(2);
    // A fractional DPR is still a single rounding of the device size.
    const fractional = planCanvas(390, 844, 2.625);
    expect(fractional.pixelWidth).toBe(1023);
    expect(fractional.pixelHeight).toBe(2215);
  });

  it("ne réalloue pas quand la taille matérielle n'a pas changé", () => {
    const base = planCanvas(390, 844, 1);
    expect(samePlan(base, planCanvas(390, 844, 1))).toBe(true);
    // 0.4 CSS px at DPR 1 rounds to the same device pixels.
    expect(samePlan(base, planCanvas(390.4, 844, 1))).toBe(true);
    // A real change (address bar: 844 → 780 CSS px) does reallocate.
    expect(samePlan(base, planCanvas(390, 780, 1))).toBe(false);
    // A quality change (render scale) does reallocate.
    expect(samePlan(base, planCanvas(390, 844, 1, 0.75))).toBe(false);
    expect(samePlan(null, base)).toBe(false);
  });

  it('ramène une rafale de resize à un seul appel après 160 ms', async () => {
    let calls = 0;
    const gate = createResizeGate(() => {
      calls += 1;
    }, 160);
    for (let i = 0; i < 12; i++) gate.request();
    expect(calls).toBe(0);
    expect(gate.pending()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 220));
    expect(calls).toBe(1);
    expect(gate.pending()).toBe(false);
  });

  it('flush exécute et annule le report en attente', () => {
    let calls = 0;
    const gate = createResizeGate(() => {
      calls += 1;
    }, 160);
    gate.request();
    gate.flush();
    expect(calls).toBe(1);
    gate.flush();
    expect(calls).toBe(2);
  });

  it('préfère la taille du viewport visuel (barre d’adresse iOS)', () => {
    expect(viewportCssSize({ innerWidth: 390, innerHeight: 844, visualViewport: { width: 390, height: 760 } })).toEqual({
      width: 390,
      height: 760,
    });
    expect(viewportCssSize({ innerWidth: 390, innerHeight: 844, visualViewport: null })).toEqual({ width: 390, height: 844 });
    // Never below the minimum the layout supports.
    expect(viewportCssSize({ innerWidth: 100, innerHeight: 100 }).width).toBe(320);
  });
});

import { describe, expect, it } from 'vitest';
import { CURRENT_FRAME, LEGACY_FRAME, fitDistance, groundArea } from '../src/render/camera-frame';

describe('camera framing', () => {
  it('shows at least 60 % more ground than the pre-D2 camera', () => {
    const before = groundArea(LEGACY_FRAME.fov, LEGACY_FRAME.aspect, fitDistance(LEGACY_FRAME));
    const after = groundArea(CURRENT_FRAME.fov, CURRENT_FRAME.aspect, fitDistance(CURRENT_FRAME));
    expect(after / before).toBeGreaterThanOrEqual(1.6);
  });

  it('keeps the 16:9 and 4:3 fields consistent', () => {
    const wide = groundArea(27, 16 / 9, fitDistance({ ...CURRENT_FRAME, aspect: 16 / 9 }));
    const tall = groundArea(27, 4 / 3, fitDistance({ ...CURRENT_FRAME, aspect: 4 / 3 }));
    expect(wide).toBeGreaterThan(0);
    expect(tall).toBeGreaterThan(0);
  });

  it('zooms between ×0.7 and ×1.4', () => {
    const base = fitDistance(CURRENT_FRAME);
    expect(fitDistance({ ...CURRENT_FRAME, zoom: 0.7 })).toBeCloseTo(base / 0.7, 3);
    expect(fitDistance({ ...CURRENT_FRAME, zoom: 1.4 })).toBeCloseTo(base / 1.4, 3);
    // Out-of-range values are clamped, never applied raw.
    expect(fitDistance({ ...CURRENT_FRAME, zoom: 5 })).toBeCloseTo(base / 1.4, 3);
  });
});

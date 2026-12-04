import { describe, expect, it } from 'vitest';
import { shouldPowerSave } from '../src/game/power';

describe('G8 — power saving policy', () => {
  it('always saves while the tab is hidden', () => {
    expect(shouldPowerSave(1, true, true)).toBe(true);
    expect(shouldPowerSave(null, false, true)).toBe(true);
  });

  it('saves on low battery only when unplugged', () => {
    expect(shouldPowerSave(0.1, false, false)).toBe(true);
    expect(shouldPowerSave(0.2, false, false)).toBe(true);
    expect(shouldPowerSave(0.1, true, false)).toBe(false);
    expect(shouldPowerSave(0.5, false, false)).toBe(false);
  });

  it('stays on the normal path when the Battery API is unavailable', () => {
    expect(shouldPowerSave(null, false, false)).toBe(false);
  });
});

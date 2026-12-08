import { createSave } from '../../src/core/save';
import type { GameHost } from '../../src/game/game';
import { Game } from '../../src/game/game';
import type { SaveData } from '../../src/types';

/**
 * The simulation is DOM-aware (input listeners, debug URL), so the unit tests
 * give it the smallest possible browser shell. No rendering is involved:
 * Game.update is pure simulation.
 */
export function installDom(): void {
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const windowStub = {
    addEventListener(type: string, fn: (...args: unknown[]) => void) {
      let set = listeners.get(type);
      if (!set) listeners.set(type, (set = new Set()));
      set.add(fn);
    },
    removeEventListener(type: string, fn: (...args: unknown[]) => void) {
      listeners.get(type)?.delete(fn);
    },
    localStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
  };
  const canvasStub = {
    width: 1280,
    height: 720,
    addEventListener: () => {},
    removeEventListener: () => {},
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    style: {},
    getContext: () => null,
  };
  (globalThis as Record<string, unknown>).window = windowStub;
  (globalThis as Record<string, unknown>).location = { search: '' };
  (globalThis as Record<string, unknown>).document = {
    baseURI: 'http://localhost/',
    addEventListener: () => {},
    removeEventListener: () => {},
    visibilityState: 'visible',
    hidden: false,
    body: { classList: { add: () => {}, remove: () => {}, toggle: () => {} } },
    documentElement: { style: {} },
    createElement: () => canvasStub,
    querySelector: () => null,
  };
  (globalThis as Record<string, unknown>).HTMLInputElement = class {};
  (globalThis as Record<string, unknown>).HTMLTextAreaElement = class {};
  return void canvasStub;
}

export function makeHost(): GameHost & { toasts: string[]; choices: string[] } {
  const toasts: string[] = [];
  const choices: string[] = [];
  const noop = () => {};
  return {
    toasts,
    choices,
    syncHud: noop,
    toast: (message: string) => toasts.push(message),
    showReward: noop,
    showWaveSummary: noop,
    showCards: noop,
    showDefeat: noop,
    showLevelUp: noop,
    showRelic: noop,
    showBuildMenu: noop,
    showSlotInfo: noop,
    showBranchMenu: noop,
    closeModal: noop,
    showPause: noop,
    showTrainingChoice: (domain: string) => choices.push(domain),
    onTutorial: noop,
    refreshAll: noop,
  } as unknown as GameHost & { toasts: string[]; choices: string[] };
}

export function makeGame(save: SaveData = createSave()) {
  installDom();
  const canvas = {
    width: 1280,
    height: 720,
    addEventListener: () => {},
    removeEventListener: () => {},
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    style: {},
    getContext: () => null,
  } as unknown as HTMLCanvasElement;
  const host = makeHost();
  const game = new Game(canvas, save, host);
  return { game, host, save };
}

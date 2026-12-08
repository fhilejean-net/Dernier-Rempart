/**
 * A3 — écran titre.
 *
 * The title is mounted before the 3D assets finish loading, so the player
 * sees the crest and a real progress bar instead of a white page. The canvas
 * behind it shows a slow camera orbit once `main.ts` has built the world.
 * `?skiptitle=1` and `navigator.webdriver` skip the screen entirely so every
 * existing e2e test keeps starting in-game; `?title=1` forces it in tests.
 */
export interface TitleActions {
  hasSave: boolean;
  onContinue: () => void;
  onNewGame: () => void;
  onSettings: () => void;
  onCredits: () => void;
}

export interface TitleScreen {
  el: HTMLElement;
  setProgress: (ratio: number) => void;
  /** Show a panel (settings, credits) and return its body for wiring. */
  panel: (html: string) => HTMLElement;
  closePanel: () => void;
  ready: () => void;
  destroy: () => void;
}

const CREST = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M5 21V7h3V4h3v3h2V4h3v3h3v14"/><path d="M9 21v-5h6v5M9 10h6v3H9z"/></svg>`;

export function mountTitle(actions: TitleActions): TitleScreen {
  const el = document.createElement('div');
  el.id = 'title-screen';
  el.innerHTML = `
    <div class="title-veil" aria-hidden="true"></div>
    <div class="title-panel">
      <div class="title-crest" aria-hidden="true">${CREST}</div>
      <h1 class="title-name">Dernier Rempart</h1>
      <p class="title-tag">Bâtissez. Défendez. Prospérez.</p>
      <nav class="title-menu" aria-label="Menu principal">
        ${actions.hasSave ? '<button type="button" class="btn gold" data-title="continue" disabled>Continuer</button>' : ''}
        <button type="button" class="btn ${actions.hasSave ? '' : 'gold'}" data-title="new">Nouvelle partie</button>
        <button type="button" class="btn" data-title="settings">Réglages</button>
        <button type="button" class="btn" data-title="credits">Crédits</button>
      </nav>
      <div class="title-load" role="status" aria-live="polite">
        <div class="title-track"><i></i></div>
        <span class="title-load-text">Chargement… 0 %</span>
      </div>
    </div>
    <div class="title-sheet" hidden>
      <div class="title-sheet-body"></div>
      <button type="button" class="btn ghost title-close">Retour</button>
    </div>
  `;
  document.body.appendChild(el);
  const track = el.querySelector<HTMLElement>('.title-track i')!;
  const loadRow = el.querySelector<HTMLElement>('.title-load')!;
  const loadText = el.querySelector<HTMLElement>('.title-load-text')!;
  const sheet = el.querySelector<HTMLElement>('.title-sheet')!;
  const sheetBody = el.querySelector<HTMLElement>('.title-sheet-body')!;
  const buttons = [...el.querySelectorAll<HTMLButtonElement>('[data-title]')];

  const openSheet = (html: string): void => {
    sheetBody.innerHTML = html;
    sheet.hidden = false;
  };
  const closeSheet = (): void => {
    sheet.hidden = true;
    sheetBody.innerHTML = '';
  };

  el.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-title], .title-close, [data-confirm]');
    if (!target) return;
    const confirm = target.dataset.confirm;
    if (confirm === 'yes') {
      actions.onNewGame();
      return;
    }
    if (confirm === 'no') {
      closeSheet();
      return;
    }
    switch (target.dataset.title) {
      case 'continue':
        actions.onContinue();
        break;
      case 'new':
        // A save is only overwritten after an explicit confirmation.
        if (actions.hasSave) {
          openSheet(`<h2>Nouvelle partie</h2>
            <p>Ta partie en cours sera effacée. Les couronnes et les achats ne seront pas remboursés.</p>
            <div class="title-confirm">
              <button type="button" class="btn gold" data-confirm="yes">Tout effacer et recommencer</button>
              <button type="button" class="btn ghost" data-confirm="no">Annuler</button>
            </div>`);
        } else {
          actions.onNewGame();
        }
        break;
      case 'settings':
        actions.onSettings();
        break;
      case 'credits':
        actions.onCredits();
        break;
      default:
        break;
    }
  });
  el.querySelector('.title-close')!.addEventListener('click', closeSheet);

  return {
    el,
    panel: (html: string) => {
      openSheet(html);
      return sheetBody;
    },
    closePanel: closeSheet,
    setProgress: (ratio: number) => {
      const percent = Math.max(0, Math.min(100, Math.round(ratio * 100)));
      track.style.width = `${percent}%`;
      loadText.textContent = percent >= 100 ? 'Prêt' : `Chargement… ${percent} %`;
      el.dataset.progress = String(percent);
    },
    ready: () => {
      loadRow.classList.add('done');
      for (const button of buttons) button.disabled = false;
      el.dataset.ready = 'true';
    },
    destroy: () => el.remove(),
  };
}

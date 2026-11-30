import { describe, expect, it } from 'vitest';
import { setLang, t } from '../src/data/i18n';

describe('internationalisation', () => {
  it('fournit le français et l’anglais pour les clés essentielles', () => {
    setLang('fr');
    expect(t('hud.launch')).toBe('Lancer la vague');
    expect(t('toast.missingCoins', { n: 12 })).toContain('12');
    setLang('en');
    expect(t('hud.launch')).toBe('Start wave');
    expect(t('hud.wave', { n: 7 })).toBe('Wave 7');
    setLang('fr');
  });
});

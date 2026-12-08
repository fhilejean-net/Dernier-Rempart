import cinzelUrl from './fonts/Cinzel.ttf?url';
import notoRegularUrl from './fonts/NotoSans-Regular.ttf?url';
import notoBoldUrl from './fonts/NotoSans-Bold.ttf?url';

/**
 * B2 — the game ships its own faces, and loads them explicitly.
 *
 * A `@font-face` rule is not enough on every machine: some headless Chromium
 * builds (the CI and capture boxes, which have no system font at all) mark
 * every CSS-declared face as `error` with a network error, while the same file
 * loads perfectly through the FontFace API. Loading here makes the three
 * faces real `document.fonts` entries, so `document.fonts.ready` and the
 * `?debug=1` overlay tell the truth on those machines too.
 */
const FACES = [
  { family: 'Cinzel', weight: '400', url: cinzelUrl },
  { family: 'Noto Sans', weight: '400', url: notoRegularUrl },
  { family: 'Noto Sans', weight: '700', url: notoBoldUrl },
] as const;

export function loadFonts(): Promise<void> {
  return Promise.all(
    FACES.map(async (spec) => {
      try {
        const face = new FontFace(spec.family, `url(${spec.url})`, {
          weight: spec.weight,
          style: 'normal',
        });
        await face.load();
        document.fonts.add(face);
      } catch {
        // A missing face falls back to the system stack; the overlay reports it.
      }
    }),
  ).then(() => undefined);
}

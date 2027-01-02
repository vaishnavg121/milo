import { fontFaceCss, previewFamily, type LocalFont } from '../../shared/fontLibrary';
import { onPhone } from './device';
import { request } from './state';

/**
 * Registers the @font-face rules for fonts Milo serves itself (bundled, downloaded, imported), so any
 * part of the window can use them by family name. Catalog previews get private family names.
 */
let local: LocalFont[] = [];
const previews = new Set<string>();
const listeners = new Set<(fonts: LocalFont[]) => void>();

function style(id: string) {
  let el = document.getElementById(id) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = id;
    document.head.appendChild(el);
  }
  return el;
}

export async function loadFontFaces() {
  try {
    local = (await request('fonts.library', undefined)).local;
    style('milo-font-faces').textContent = fontFaceCss(local);
    listeners.forEach((l) => l(local));
  } catch {
    /* fonts stay on the system defaults */
  }
  return local;
}

export const localFonts = () => local;
export function onLocalFonts(listener: (fonts: LocalFont[]) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** A preview face for a catalog font (fetched once by Milo, cached; not added to your fonts). */
export function ensurePreview(id: string) {
  // The pictures of the letters are on the computer, and the phone shows none.
  if (onPhone || previews.has(id) || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(id)) return;
  previews.add(id);
  style('milo-font-previews').textContent = [...previews]
    .map((p) => `@font-face{font-family:"${previewFamily(p)}";src:url("/font-preview/${p}.woff2") format("woff2");font-display:swap;}`)
    .join('\n');
}

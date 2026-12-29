import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** The entries that a program called Milo or Electron can take over. Only read here. */
const entries = () => ['Milo.lnk', 'Electron.lnk'].map((n) => path.join(process.env.APPDATA || '', 'Microsoft/Windows/Start Menu/Programs', n));
const state = () => entries().map((f) => (existsSync(f) ? createHash('sha256').update(readFileSync(f)).digest('hex') : 'none')).join();

/** For Playwright: the tests fail as a whole when they changed the Start menu of the computer they run on. */
export default function watchStartMenu() {
  if (process.platform !== 'win32') return;
  const before = state();
  return () => {
    if (state() !== before) throw Error('A test changed the entry of Milo or Electron in the Start menu of this computer. Find out which one, repair the entry, and do not go on.');
  };
}

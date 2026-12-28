import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultStudio, type ThemeStudio } from '../shared/appearance';
import { logoColours } from '../shared/logo';
import { iconFile } from './logo';

type Shortcut = { target: string; icon?: string };
type Deps = {
  /** Where icons in other colours are kept. */
  folder: string;
  /** The icon that comes with Milo, in his own green. */
  own: string;
  /** Gives the window and the place by the clock the new icon. */
  use: (icon: string) => void;
  /** Milo's shortcuts: which may exist, how to read them, and how to give them another icon. */
  shortcuts?: { files: string[]; program: string; read: (file: string) => Shortcut; write: (file: string, icon: string) => void };
};

/** Milo's icon in the colours of the chosen theme: in the window, by the clock, and on the shortcuts to him. */
export class AppIcon {
  /** The icon as it is now. */
  path: string;
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor(private deps: Deps) {
    this.path = deps.own;
  }

  /** While a colour is being picked, many come one after another. */
  soon(studio: () => [ThemeStudio, boolean]) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.set(...studio()), 400);
  }

  set(studio: ThemeStudio, systemLight: boolean) {
    clearTimeout(this.timer);
    try {
      const colours = logoColours(studio, systemLight);
      const plain = JSON.stringify(colours) === JSON.stringify(logoColours(defaultStudio));
      // A new name for new colours, because Windows remembers an icon by its name.
      const name = `milo-${createHash('sha256').update(JSON.stringify(colours)).digest('hex').slice(0, 12)}.ico`;
      const icon = plain ? this.deps.own : join(this.deps.folder, name);
      if (!plain && !existsSync(icon)) {
        mkdirSync(this.deps.folder, { recursive: true });
        writeFileSync(icon, iconFile(colours));
      }
      if (icon !== this.path) {
        this.path = icon;
        this.deps.use(icon);
      }
      this.dress(icon);
      if (existsSync(this.deps.folder)) for (const old of readdirSync(this.deps.folder)) if (old !== name && /^milo-[0-9a-f]{12}\.ico$/.test(old)) rmSync(join(this.deps.folder, old), { force: true });
    } catch (e) {
      // Without another icon Milo works just as well.
      console.warn('Milo could not change his icon.', (e as Error).message);
    }
  }

  /** Only shortcuts that start this very Milo, and only when their icon is another one. */
  private dress(icon: string) {
    const all = this.deps.shortcuts;
    for (const file of all?.files || []) {
      try {
        if (!existsSync(file)) continue;
        const now = all!.read(file);
        if (now.target.toLowerCase() !== all!.program.toLowerCase()) continue;
        // One that shows the program's own picture has no icon of its own, or names the program for it.
        const has = now.icon && now.icon.toLowerCase() !== all!.program.toLowerCase() ? now.icon : this.deps.own;
        if (has.toLowerCase() !== icon.toLowerCase()) all!.write(file, icon === this.deps.own ? all!.program : icon);
      } catch {
        // A shortcut that cannot be read or changed stays as it is.
      }
    }
  }
}

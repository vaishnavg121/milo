import { Menu, Tray, type MenuItemConstructorOptions } from 'electron';
import { workLine, type AtWork } from './agentNews';

/** Milo's icon by the clock. It is there while Milo may go on without its window. */
export class Background {
  private tray: Tray | null = null;
  constructor(
    private deps: {
      icon: string;
      open: (chatId?: string, auto?: boolean) => void;
      updates: () => void;
      quit: () => void;
      atWork: () => AtWork[];
    },
  ) {}

  /** False when the system has no place for the icon: then closing the window must end Milo. */
  get shown() {
    return Boolean(this.tray && !this.tray.isDestroyed());
  }

  show(on: boolean) {
    if (!on) {
      this.tray?.destroy();
      this.tray = null;
      return;
    }
    if (this.shown) return this.update();
    try {
      this.tray = new Tray(this.deps.icon);
    } catch {
      this.tray = null;
      return;
    }
    this.tray.on('click', () => this.deps.open());
    // Made at the moment it opens, so it says what is true now. Linux only shows a menu that was set before.
    if (process.platform !== 'linux') this.tray.on('right-click', () => this.tray?.popUpContextMenu(this.menu()));
    this.update();
  }

  /** In other colours, when the user chose another theme. */
  wear(icon: string) {
    this.deps.icon = icon;
    if (this.shown) this.tray!.setImage(icon);
  }

  update() {
    if (!this.shown) return;
    this.tray!.setToolTip(`Milo\n${workLine(this.deps.atWork())}`);
    if (process.platform === 'linux') this.tray!.setContextMenu(this.menu());
  }

  template(): MenuItemConstructorOptions[] {
    const all = this.deps.atWork();
    return [
      { label: 'Open Milo', click: () => this.deps.open() },
      { type: 'separator' },
      { label: workLine(all), enabled: false },
      ...all.slice(0, 8).map((a) => ({ label: `${a.who}: ${a.title.slice(0, 60)}`.replaceAll('&', '&&'), click: () => this.deps.open(a.chatId, a.auto) })),
      { type: 'separator' },
      { label: 'Check for updates', click: () => this.deps.updates() },
      { label: 'Quit Milo', click: () => this.deps.quit() },
    ];
  }
  private menu = () => Menu.buildFromTemplate(this.template());
}

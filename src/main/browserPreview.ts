import { BrowserWindow, WebContentsView, session } from 'electron';
import { previewURL } from './policy';
import type { PreviewState } from '../shared/browser';
export class BrowserPreview {
  private view: WebContentsView | null = null;
  private error = '';
  private attached = false;
  constructor(private host: () => BrowserWindow | null) {}
  private ensure() {
    if (this.view && !this.view.webContents.isDestroyed()) return this.view;
    const isolated = session.fromPartition('milo-preview');
    isolated.setPermissionRequestHandler((_wc, _p, callback) => callback(false));
    isolated.setPermissionCheckHandler(() => false);
    isolated.on('will-download', (event) => event.preventDefault());
    const view = new WebContentsView({
      webPreferences: {
        session: isolated,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        navigateOnDragDrop: false,
      },
    });
    view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const guard = (event: Electron.Event, url: string) => {
      try {
        previewURL(url);
      } catch {
        event.preventDefault();
        this.error = 'Blocked unsupported preview navigation.';
      }
    };
    view.webContents.on('will-navigate', guard);
    view.webContents.on('will-redirect', guard);
    view.webContents.on('did-fail-load', (_event, code, _desc, _url, main) => {
      if (main && code !== -3)
        this.error = `Navigation failed (${code}). Check the address or server.`;
    });
    view.webContents.on('render-process-gone', () => {
      this.error = 'Preview renderer stopped. Reload to retry.';
    });
    view.setVisible(false);
    this.view = view;
    return view;
  }
  state(): PreviewState {
    const wc = this.view?.webContents;
    return {
      url: wc && !wc.isDestroyed() ? wc.getURL() : '',
      title: wc && !wc.isDestroyed() ? wc.getTitle() : '',
      loading: wc && !wc.isDestroyed() ? wc.isLoading() : false,
      error: this.error,
      canBack: wc && !wc.isDestroyed() ? wc.navigationHistory.canGoBack() : false,
      canForward: wc && !wc.isDestroyed() ? wc.navigationHistory.canGoForward() : false,
    };
  }
  async action(action: 'open' | 'back' | 'forward' | 'reload' | 'hide' | 'state', url?: string) {
    if (action === 'hide') {
      const focused = this.view?.webContents.isFocused();
      this.view?.setVisible(false);
      if (focused) this.host()?.webContents.focus();
      return this.state();
    }
    if (action === 'state') return this.state();
    const view = this.ensure(),
      wc = view.webContents;
    this.error = '';
    if (action === 'open') {
      const target = previewURL(url || '');
      void wc.loadURL(target).catch(() => {});
    } else if (action === 'reload') wc.reload();
    else if (action === 'back' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    else if (action === 'forward' && wc.navigationHistory.canGoForward())
      wc.navigationHistory.goForward();
    return this.state();
  }
  bounds(rect: { x: number; y: number; width: number; height: number; visible: boolean }) {
    const host = this.host();
    if (!host || !this.view) return false;
    if (!this.attached) {
      host.contentView.addChildView(this.view);
      this.attached = true;
    }
    // Renderer rectangles are CSS pixels; native views use window DIPs. OS
    // display scaling is already handled by Electron and must not be reapplied.
    const zoom = host.webContents.getZoomFactor();
    const [w, h] = host.getContentSize(),
      x = Math.max(0, Math.min(w, Math.round(rect.x * zoom))),
      y = Math.max(Math.round(48 * zoom), Math.min(h, Math.round(rect.y * zoom))),
      width = Math.max(0, Math.min(w - x, Math.round(rect.width * zoom))),
      height = Math.max(0, Math.min(h - y, Math.round(rect.height * zoom)));
    this.view.setBounds({ x, y, width, height });
    if (!rect.visible && this.view.webContents.isFocused()) host.webContents.focus();
    this.view.setVisible(
      rect.visible && width >= 50 && height >= 40 && host.isVisible() && !host.isMinimized(),
    );
    return true;
  }
  close() {
    const view = this.view;
    this.view = null;
    const host = this.host();
    if (view) {
      if (host && !host.isDestroyed() && this.attached) host.contentView.removeChildView(view);
      if (!view.webContents.isDestroyed()) view.webContents.close();
    }
    this.attached = false;
  }
}

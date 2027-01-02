// v0.10.4 Checkpoint G: the conversation with Side Chat and Workspace Hub across window sizes, zoom,
// Comic Sans MS and the light theme. Geometry is measured; screenshots are saved for inspection.
import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { useLook } from '../support/ui';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';

const out = 'artifacts/v0.10.4-verification/layout';

async function capture(app: ElectronApplication, name: string) {
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'));
  await writeFile(`${out}/${name}.png`, Buffer.from(png, 'base64'));
}
async function size(app: ElectronApplication, page: Page, w: number, h: number, zoom: number) {
  await app.evaluate(({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.unmaximize();
    win.setContentSize(w, h);
  }, [w, h] as const);
  await page.evaluate(async (z) => (window as any).milo.invoke('preferences.update', { zoomFactor: z }), zoom);
  await page.waitForTimeout(500);
}
/** Problems in the rendered conversation + panel, measured in the page. */
function measure(page: Page) {
  return page.evaluate(() => {
    const issues: string[] = [];
    const vw = innerWidth;
    if (document.documentElement.scrollWidth > vw + 1) issues.push(`page wider than window ${document.documentElement.scrollWidth} > ${vw}`);
    for (const name of ['Side chat', 'Workspace hub']) {
      const b = document.querySelector<HTMLElement>(`[aria-label="${name}"]`);
      const r = b?.getBoundingClientRect();
      if (!b || !r || !r.width) issues.push(`${name} button not visible`);
      else if (r.right > vw + 1 || r.left < 0) issues.push(`${name} button outside the window`);
    }
    const dock = document.querySelector<HTMLElement>('.right-dock');
    const view = document.querySelector<HTMLElement>('.chat-view');
    if (dock) {
      const d = dock.getBoundingClientRect();
      if (d.right > vw + 1) issues.push(`panel extends past the window (${Math.round(d.right)} > ${vw})`);
      if (!dock.classList.contains('is-overlay') && view && view.getBoundingClientRect().width < 480) issues.push(`main conversation squeezed to ${Math.round(view.getBoundingClientRect().width)}px`);
      for (const el of Array.from(dock.querySelectorAll<HTMLElement>('button, select, input'))) {
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > d.right + 1 || r.left < d.left - 1)) issues.push(`control outside the panel: ${el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 30)}`);
      }
      const body = dock.querySelector<HTMLElement>('.right-dock-body');
      if (body && body.scrollWidth > body.clientWidth + 2) issues.push(`panel scrolls sideways ${body.scrollWidth} > ${body.clientWidth}`);
    }
    return { issues, overlay: Boolean(dock?.classList.contains('is-overlay')), width: vw };
  });
}

test('combined layout: toolbar buttons, Side Chat and Workspace Hub at every size and zoom, with Comic Sans MS and the light theme', async () => {
  test.setTimeout(600000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-layout-0104-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  const app = await electron.launch({ args: ['.'], env: environment(path.join(root, 'data')) });
  const page = await app.firstWindow();
  const report: unknown[] = [];
  const problems: string[] = [];
  try {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    // A saved conversation (the toolbar belongs to a conversation).
    const id = await page.evaluate(async () => {
      const chat = (await (window as any).milo.invoke('chat.create', { title: 'Layout check' })).value;
      await (window as any).milo.invoke('message.save', { chatId: chat.id, content: 'A message so the conversation has content.' }).catch(() => {});
      return chat.id;
    });
    await page.evaluate((id) => (window as any).milo.invoke('ui.route', { page: 'chat', id }), id);
    await page.reload();
    await page.locator('.chat-view').waitFor({ timeout: 20000 });
    const variants: [string, () => Promise<void>][] = [
      ['default', async () => {}],
      ['comic', async () => {
        await page.evaluate(async () => (window as any).milo.invoke('preferences.update', { typography: { ui: 'Comic Sans MS', chat: 'Comic Sans MS', chatSize: 15, chatLineHeight: 1.6, code: null, codeLineHeight: 1.5, terminal: null, terminalLineHeight: 1.2 } }));
        // The renderer reads preferences from its snapshot: reload so the fonts really apply.
        await page.reload();
        await page.locator('.chat-view').waitFor({ timeout: 20000 });
        await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontFamily)).toContain('Comic Sans MS');
      }],
      ['light', async () => {
        await page.evaluate(async () => {
          const snap = (await (window as any).milo.invoke('snapshot', undefined)).value;
          await (window as any).milo.invoke('preferences.update', { typography: null === snap ? undefined : { ui: null, chat: null, chatSize: 15, chatLineHeight: 1.6, code: null, codeLineHeight: 1.5, terminal: null, terminalLineHeight: 1.2 } });
        });
        await size(app, page, 1440, 900, 1);
        await page.getByRole('button', { name: 'Settings', exact: true }).click();
        await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'Appearance', exact: true }).click();
        await page.getByRole('group', { name: 'Appearance mode' }).getByRole('button', { name: 'Light', exact: true }).click();
        await useLook(page);
        await page.goBack().catch(() => {});
        await page.evaluate((id) => (window as any).milo.invoke('ui.route', { page: 'chat', id }), id);
        await page.reload();
        await page.locator('.chat-view').waitFor({ timeout: 20000 });
      }],
    ];
    for (const [variant, apply] of variants) {
      await apply();
      const sizes: [number, number, number][] =
        variant === 'default'
          ? [[1920, 1080, 1], [1600, 900, 1], [1440, 900, 1], [1280, 800, 1], [1024, 768, 1], [900, 640, 1], [1440, 900, 0.8], [1440, 900, 0.9], [1440, 900, 1.1], [1440, 900, 1.25], [1280, 800, 1.5]]
          : [[1440, 900, 1], [1024, 768, 1.25]];
      for (const [w, h, z] of sizes) {
        await size(app, page, w, h, z);
        const tag = `${variant}-${w}x${h}@${Math.round(z * 100)}`;
        const closed = await measure(page);
        problems.push(...closed.issues.map((i) => `${tag} (closed): ${i}`));
        for (const tab of ['Side chat', 'Workspace hub']) {
          await page.getByRole('button', { name: tab, exact: true }).click();
          // v0.10.5: Workspace Hub is a pop-up; its full view is the panel.
          if (tab === 'Workspace hub') await page.getByRole('dialog', { name: 'Workspace Hub' }).getByRole('button', { name: 'Open full view' }).first().click();
          await page.locator('.right-dock').waitFor();
          await page.waitForTimeout(400);
          const open = await measure(page);
          problems.push(...open.issues.map((i) => `${tag} (${tab}): ${i}`));
          report.push({ tag, tab, overlay: open.overlay });
          if (['default-1440x900@100', 'default-1024x768@100', 'default-900x640@100', 'default-1280x800@150', 'comic-1440x900@100', 'light-1440x900@100', 'comic-1024x768@125'].includes(tag)) await capture(app, `${tag}-${tab.replace(' ', '-').toLowerCase()}`);
          // Close it again: with the panel's own button (an overlay covers the toolbar on narrow windows).
          await page.locator('.right-dock').getByRole('button', { name: 'Close panel', exact: true }).click();
          await page.waitForTimeout(200);
        }
      }
    }
    await writeFile(`${out}/layout.json`, JSON.stringify({ report, problems }, null, 2));
    expect(problems).toEqual([]);
  } finally {
    await app.close();
  }
});

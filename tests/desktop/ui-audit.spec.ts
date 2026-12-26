// Visual audit (MILO_UI_AUDIT=1, MILO_UI_AUDIT_OUT=artifacts/ui-polish/<stage>): screenshots of the main
// screens at several window sizes, zoom levels and themes, plus measured layout defects. STUB CLIs.
import { expect, test, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { openPage } from '../support/ui';

const out = process.env.MILO_UI_AUDIT_OUT || 'artifacts/ui-polish/audit';
test.skip(process.env.MILO_UI_AUDIT !== '1', 'Audit run only');

/** Layout defects measured in the page itself (nothing guessed from source). */
async function measure(page: Page, scope: string) {
  return page.evaluate((scope) => {
    const root = (document.querySelector(scope) as HTMLElement) || document.body;
    const vw = innerWidth;
    const vh = innerHeight;
    const issues: string[] = [];
    const label = (el: Element) => (el.getAttribute('aria-label') || (el as HTMLElement).innerText || el.className || el.tagName).toString().trim().replace(/\s+/g, ' ').slice(0, 60);
    // Horizontal overflow of scroll containers inside the scope.
    for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))]) {
      const style = getComputedStyle(el);
      if (/(auto|scroll)/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 2) issues.push(`horizontal scroll: ${label(el)} (${el.scrollWidth} > ${el.clientWidth})`);
    }
    if (document.documentElement.scrollWidth > vw + 1) issues.push(`page wider than window (${document.documentElement.scrollWidth} > ${vw})`);
    // Buttons stretched across their container, or outside the window.
    for (const b of Array.from(root.querySelectorAll<HTMLElement>('button, [role=button]'))) {
      const r = b.getBoundingClientRect();
      if (!r.width || !r.height || b.closest('[hidden]')) continue;
      const parent = b.parentElement!.getBoundingClientRect();
      const text = label(b);
      if (r.width > 280 && parent.width && r.width / parent.width > 0.92 && !b.matches('[role=option], .quick-model-row *, .settings-categories *, .runtime-switch *, .model-chip, .settings-search-results *, summary'))
        issues.push(`stretched button: "${text}" ${Math.round(r.width)}px of ${Math.round(parent.width)}px`);
      if (r.right > vw + 1 || r.left < -1) issues.push(`button outside window horizontally: "${text}"`);
    }
    // Text clipped horizontally (ellipsis is fine; hard clipping is not).
    for (const el of Array.from(root.querySelectorAll<HTMLElement>('h1, h2, h3, label, p, button'))) {
      const s = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 2 && s.overflow === 'hidden' && s.textOverflow !== 'ellipsis') issues.push(`clipped text: "${label(el)}"`);
    }
    return { scope, viewport: `${vw}x${vh}`, issues: [...new Set(issues)].slice(0, 60) };
  }, scope);
}

async function size(app: ElectronApplication, w: number, h: number) {
  await app.evaluate(({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.unmaximize();
    win.setContentSize(w, h);
  }, [w, h]);
  await new Promise((r) => setTimeout(r, 250));
}
const zoom = async (app: ElectronApplication, z: number) => {
  await app.evaluate(({ BrowserWindow }, f) => BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(f), z);
  await new Promise((r) => setTimeout(r, 700));
};

test('UI audit: screenshots and measured layout defects', async () => {
  test.setTimeout(600000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-ui-audit-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir, fakes.cursorDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  const report: unknown[] = [];
  const shot = async (name: string, scope = 'body') => {
    await new Promise((r) => setTimeout(r, 200));
    // Electron's own capture: exactly what the window shows, also under application zoom.
    const png = await app
      .evaluate(async ({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0];
        win.show();
        win.focus();
        return (await win.webContents.capturePage()).toPNG().toString('base64');
      })
      .catch(() => null);
    if (png) await writeFile(`${out}/${name}.png`, Buffer.from(png, 'base64'));
    else await page.screenshot({ path: `${out}/${name}.png` });
    report.push({ name, ...(await measure(page, scope)) });
  };
  try {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as any;
    }, project);
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    await size(app, 1440, 900);
    await shot('01-home-1440');

    // Conversation with a Codex turn, picker, handoff.
    await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await picker.getByRole('button', { name: 'Codex', exact: true }).click();
    const chip = page.getByRole('button', { name: 'Choose Codex model', exact: true });
    if (!(await picker.isVisible().catch(() => false))) await chip.click();
    await picker.getByRole('option', { name: /Stub Model/ }).first().click().catch(() => {});
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.getByLabel('Codex draft message').fill('Create calc.py with an add function.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 20000 });
    await page.getByLabel('Codex draft message').fill('A draft that must survive Settings.');
    await shot('02-chat-1440', '.chat-page, main');
    await chip.click();
    await shot('03-picker-codex-1440', '.quick-picker');
    await picker.getByRole('button', { name: 'OpenCode', exact: true }).click();
    await shot('04-picker-opencode-1440', '.quick-picker');
    await page.keyboard.press('Escape');
    // Handoff to Claude Code.
    if (!(await picker.isVisible().catch(() => false))) await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
    await picker.getByRole('button', { name: 'Claude Code', exact: true }).click().catch(() => {});
    const panel = page.getByRole('region', { name: /Continue with Claude Code/ });
    await panel.getByRole('button', { name: 'Continue', exact: true }).waitFor({ timeout: 20000 }).catch(() => {});
    await shot('05a-handoff-1440', '.quick-picker');
    await panel.getByRole('button', { name: 'Review context', exact: true }).click().catch(() => {});
    await panel.getByRole('radio', { name: /Custom/ }).check().catch(() => {});
    await new Promise((r) => setTimeout(r, 600));
    await shot('05b-handoff-review-custom-1440', '.quick-picker');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    // Settings via the picker's "Learn why".
    await chip.click().catch(() => {});
    const learn = picker.getByRole('list', { name: 'Runtimes that need attention' }).getByRole('button', { name: 'Learn why' }).first();
    if (await learn.isVisible().catch(() => false)) {
      await learn.click();
      await shot('06-settings-from-picker-1440', '.settings-content');
    }

    // Settings pages.
    if (!(await page.locator('.settings-content').isVisible().catch(() => false))) await page.getByRole('button', { name: 'Settings', exact: true }).click();
    for (const [section, file] of [['General', '07-settings-general'], ['AI & Agents', '08-settings-ai'], ['Account Management', '09-settings-accounts'], ['Usage & Limits', '10-settings-usage'], ['Workspace', '11-settings-workspace'], ['Advanced', '12-settings-advanced']] as const) {
      await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: section, exact: true }).click();
      await shot(`${file}-1440`, '.settings-content');
    }
    await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'AI & Agents', exact: true }).click();
    for (const id of ['runtime-management', 'provider-management', 'antigravity-management', 'codex-management', 'claude-code-management', 'cursor-management', 'jev-management']) {
      const section = page.locator(`#${id}`);
      if (!(await section.count())) continue;
      while (await page.getByRole('button', { name: 'Back to the list' }).isVisible()) await page.getByRole('button', { name: 'Back to the list' }).click();
      if (/^(runtime|provider)/.test(id)) await openPage(page, 'OpenCode');
      await section.locator('> .page-row').click();
      await shot(`13-ai-${id}-1440`, '.settings-content');
    }
    const jev = page.locator('#jev-management');
    await jev.getByLabel('Jev Playground').scrollIntoViewIfNeeded();
    await shot('14-jev-playground-1440', '.settings-content');
    await jev.getByLabel('Auto Mode preview').scrollIntoViewIfNeeded();
    await shot('15-auto-mode-1440', '.settings-content');

    // Narrow window and zoom.
    await size(app, 1024, 768);
    await page.locator('.settings-content').evaluate((el) => (el.scrollTop = 0));
    await shot('16-settings-ai-1024', '.settings-content');
    await jev.scrollIntoViewIfNeeded();
    await shot('17-jev-1024', '.settings-content');
    await zoom(app, 1.25);
    await shot('18-settings-ai-1024-zoom125', '.settings-content');
    await zoom(app, 1);
    await size(app, 1440, 900);

    // Light theme.
    // Light theme through Settings → Appearance, as a person would switch it.
    const nav = page.getByRole('navigation', { name: 'Settings sections' });
    const setBase = async (label: string) => {
      await nav.getByRole('button', { name: 'Appearance', exact: true }).click();
      await page.getByRole('group', { name: 'Appearance mode' }).getByRole('button', { name: label, exact: true }).click();
      await nav.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    };
    await setBase('Light');
    const previousTheme = 'Dark';
    report.push({ name: 'theme-switch', now: await page.evaluate(() => document.documentElement.dataset.theme) });
    await new Promise((r) => setTimeout(r, 500));
    await page.locator('.settings-content').evaluate((el) => (el.scrollTop = 0));
    await shot('19-settings-ai-light-1440', '.settings-content');
    await page.locator('.settings-content').evaluate((el) => (el.scrollTop = 0));
    await shot('19b-settings-ai-light-jev-1440', '.settings-content').catch(() => {});
    await setBase(previousTheme);

    // Back to the conversation: picker at 1024 and with zoom.
    const back = page.getByRole('button', { name: 'Back to conversation', exact: true });
    if (await back.isVisible().catch(() => false)) await back.click();
    else await page.getByRole('button', { name: /Create calc\.py/ }).first().click();
    await page.keyboard.press('Escape');
    await size(app, 1024, 768);
    await chip.click();
    await shot('20-picker-1024', '.quick-picker');
    await page.keyboard.press('Escape');
    await zoom(app, 1.5);
    await chip.click();
    await shot('21-picker-1024-zoom150', '.quick-picker');
    await page.keyboard.press('Escape');
    await zoom(app, 1);
  } finally {
    await writeFile(`${out}/measurements.json`, JSON.stringify(report, null, 2));
    await app.close();
  }
});

// v0.10.3 automated application audit (STUB CLIs): every Settings section, the conversation, the
// picker and the panels, checked for runtime errors, unlabelled controls, duplicate ids and
// overflow; plus every IPC operation called with invalid input. Findings → audit.json.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { pickAgent } from '../support/choices';

const out = 'artifacts/v0.10.3-verification';

/** Defects measured in the page (nothing guessed from source). */
function inspect(page: Page, where: string) {
  return page.evaluate((where) => {
    const issues: { where: string; kind: string; detail: string }[] = [];
    const add = (kind: string, detail: string) => issues.push({ where, kind, detail: detail.replace(/\s+/g, ' ').trim().slice(0, 140) });
    // Rendered for a person: not in a collapsed <details>, hidden subtree or zero-size box.
    const visible = (el: Element) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      const shown = typeof (el as any).checkVisibility === 'function' ? (el as any).checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }) : true;
      return shown && r.width > 0 && r.height > 0 && !el.closest('[hidden],[aria-hidden="true"]');
    };
    const name = (el: Element) => {
      const labelled = el.getAttribute('aria-labelledby');
      return (
        el.getAttribute('aria-label') ||
        (labelled ? labelled.split(' ').map((id) => document.getElementById(id)?.textContent || '').join(' ') : '') ||
        (el as HTMLElement).innerText ||
        el.getAttribute('title') ||
        ((el as HTMLInputElement).labels?.[0]?.innerText ?? '') ||
        el.getAttribute('placeholder') ||
        ''
      ).trim();
    };
    for (const el of Array.from(document.querySelectorAll('button, [role=button], a[href], [role=switch], [role=tab], [role=option], [role=menuitem]')))
      if (visible(el) && !name(el)) add('unlabelled control', el.outerHTML.slice(0, 140));
    for (const el of Array.from(document.querySelectorAll('input:not([type=hidden]), select, textarea')))
      if (visible(el) && !name(el) && !el.closest('.monaco-editor, .xterm')) add('unlabelled field', el.outerHTML.slice(0, 140));
    const ids = new Map<string, number>();
    for (const el of Array.from(document.querySelectorAll('[id]'))) if (!el.closest('.monaco-editor, .xterm, svg')) ids.set(el.id, (ids.get(el.id) || 0) + 1);
    for (const [id, n] of ids) if (n > 1) add('duplicate id', `#${id} ×${n}`);
    if (document.documentElement.scrollWidth > innerWidth + 1) add('page wider than window', `${document.documentElement.scrollWidth} > ${innerWidth}`);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('button, [role=button]'))) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > innerWidth + 1 || r.left < -1) add('control outside window', name(el));
    }
    for (const img of Array.from(document.querySelectorAll('img'))) if (visible(img) && !img.hasAttribute('alt')) add('image without alt', img.outerHTML.slice(0, 120));
    return issues;
  }, where);
}

test('application audit: screens, accessibility basics, runtime errors and IPC input validation', async () => {
  test.setTimeout(600000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-app-audit-'));
  const project = path.join(root, 'project');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }));
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [] }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir, fakes.cursorDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.'], env });
  const page = await app.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Autofill|DevTools|favicon|net::ERR_FILE_NOT_FOUND/i.test(m.text())) errors.push(`console: ${m.text().slice(0, 200)}`);
  });
  const issues: { where: string; kind: string; detail: string }[] = [];
  const check = async (where: string) => {
    await new Promise((r) => setTimeout(r, 300));
    issues.push(...(await inspect(page, where)));
  };
  try {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
      dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as any;
    }, project);
    await check('home (no folder)');
    await page.evaluate(async () => (window as any).milo.invoke('workspace.open', {}));
    await check('home (folder open)');

    // Conversation with a Codex turn.
    await page.getByRole('button', { name: /^Choose (OpenCode|Codex) model$/ }).first().click();
    const picker = page.getByRole('dialog', { name: 'Choose model' });
    await check('model picker (OpenCode)');
    await pickAgent(picker, 'Codex');
    if (!(await picker.isVisible().catch(() => false))) await page.getByRole('button', { name: 'Choose Codex model', exact: true }).click();
    await check('model picker (Codex)');
    await picker.getByRole('option', { name: /Stub Model/ }).first().click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.getByLabel('Codex draft message').fill('rich reply please');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 30000 });
    await check('conversation after a rich reply');

    // Every Settings section.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const nav = page.getByRole('navigation', { name: 'Settings sections' });
    for (const section of await nav.getByRole('button').allInnerTexts()) {
      const label = section.trim().split('\n')[0];
      if (!label) continue;
      await nav.getByRole('button', { name: label, exact: true }).click();
      await check(`Settings → ${label}`);
    }
    // Narrow window.
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.unmaximize();
      w.setContentSize(900, 700);
    });
    await nav.getByRole('button', { name: 'AI & Agents', exact: true }).click().catch(() => {});
    await check('Settings → AI & Agents at 900×700');

    // IPC: every allowed operation with invalid input must be refused, without crashing anything.
    const operations = readFileSync('src/preload/index.ts', 'utf8').match(/const operations: Operation\[\] = \[([\s\S]*?)\];/)![1].match(/'([^']+)'/g)!.map((s) => s.slice(1, -1));
    const ipc = await page.evaluate(async (ops) => {
      const bad: unknown[] = ['x'.repeat(70000), 12345, [], { zz: 1 }, { __proto__: { polluted: true }, id: '../..' }];
      const accepted: string[] = [];
      for (const op of ops)
        for (const payload of bad) {
          // The bridge resolves { ok, value | error }; a refusal must be ok: false.
          const r = await (window as any).milo.invoke(op, payload).catch((e: Error) => ({ ok: false, error: e.message }));
          if (r?.ok) accepted.push(`${op} accepted ${JSON.stringify(payload).slice(0, 40)}`);
        }
      const unknown = await (window as any).milo.invoke('not.an.operation', {}).then((r: any) => (r?.ok ? 'accepted' : r?.error));
      return { tested: ops.length, accepted, unknown, polluted: ({} as any).polluted === true };
    }, operations);
    // The app still works after the fuzzing.
    const alive = await page.evaluate(async () => Boolean((await (window as any).milo.invoke('snapshot', undefined))?.ok));
    const report = { at: new Date().toISOString(), errors, issues, ipc, alive };
    await writeFile(`${out}/audit.json`, JSON.stringify(report, null, 2));
    expect(ipc.accepted, 'every invalid IPC payload is refused').toEqual([]);
    expect(ipc.polluted).toBe(false);
    expect(ipc.unknown).toBe('Unknown operation.');
    expect(alive).toBe(true);
    expect(errors, 'no uncaught renderer errors').toEqual([]);
    expect(issues.filter((i) => i.kind !== 'image without alt'), 'no unlabelled controls, duplicate ids or overflow').toEqual([]);
  } finally {
    await app.close();
  }
});

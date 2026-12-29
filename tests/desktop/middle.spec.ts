// Where things stand: the message box and the card in the middle of the free space, in Chat, Work and Milo, with a
// panel open and closed, in small and large windows. In Milo mode nothing may lie over a button, the card or the box.
// The agents are stand-ins; nothing reaches a provider.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment } from './helpers';
import { setUpMilo } from '../support/choices';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const shots = process.env.MILO_SHOTS;
const WINDOWS = [[960, 700], [1150, 760], [1360, 860], [1600, 900], [1900, 1000]] as const;

/** Everything measured in one look, so that nothing moves in between. */
const look = (page: Page, free: string, over: string) =>
  page.evaluate(([free, over]) => {
    const box = (e: Element) => e.getBoundingClientRect();
    const seen = (e: Element) => box(e).width > 0 && box(e).height > 0 && getComputedStyle(e).visibility !== 'hidden' && Number(getComputedStyle(e).opacity) > 0;
    const middle = (e: Element) => box(e).left + box(e).width / 2;
    const all = (q: string) => [...document.querySelectorAll(q)].filter(seen);
    const room = document.querySelector(free)!;
    const form = all('.clean-conversation form').find((f) => all('textarea').some((t) => f.contains(t)));
    const card = all('.status-card')[0];
    const name = (e: Element) => (e.getAttribute('aria-label') || e.className.toString().split(' ')[0] || e.tagName) + (e.textContent ? ` “${e.textContent.trim().slice(0, 20)}”` : '');
    const fixed = [...all('.milo-rail button'), ...(card ? [card] : []), ...(form ? [form] : [])];
    const covered: string[] = [];
    const check = (a: Element, b: Element) => {
      const [x, y] = [box(a), box(b)];
      const w = Math.min(x.right, y.right) - Math.max(x.left, y.left);
      const h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
      if (w > 1 && h > 1) covered.push(`${name(a)} on ${name(b)}`);
    };
    for (const a of over ? all(over) : []) for (const b of fixed) check(a, b);
    fixed.forEach((a, i) => fixed.slice(i + 1).forEach((b) => check(a, b)));
    return {
      form: form ? Math.round(middle(form) - middle(room)) : null,
      card: card ? Math.round(middle(card) - middle(room)) : null,
      modes: form ? Math.round(middle(document.querySelector('.interface-mode')!) - middle(form)) : null,
      outside: fixed.filter((e) => box(e).left < box(room).left - 1 || box(e).right > box(room).right + 1).map(name),
      covered,
    };
  }, [free, over] as const);

test('the box and the card stand in the middle of the free space, and nothing covers a button', async () => {
  test.setTimeout(240_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-middle-'));
  const project = path.join(root, 'tip calculator');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Tips\n');
  const fakes = installFakeClis(root);
  // The agents take their time, so that the project is at work while everything is measured.
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true, autoDelay: 4000 }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: [], loggedIn: true, autoDelay: 4000 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  try {
    const page = await app.firstWindow();
    const size = async (width: number, height: number) => {
      await app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setBounds(s), { width, height });
      await page.waitForTimeout(700);
    };
    const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `${name}.png`) })));
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, project);
    await page.evaluate(async () => void (await (window as any).milo.invoke('workspace.open', {})));

    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    for (const mode of ['Chat', 'Work'] as const) {
      await page.getByRole('button', { name: mode, exact: true }).click();
      for (const [w, h] of WINDOWS) {
        await size(w, h);
        const now = () => look(page, '.clean-conversation', '');
        await expect.poll(async () => Math.abs((await now()).form ?? 999), { message: `${mode} at ${w}: the box is in the middle` }).toBeLessThan(4);
        await expect.poll(async () => Math.abs((await now()).modes ?? 999), { message: `${mode} at ${w}: under Chat, Work and Milo` }).toBeLessThan(4);
        await shot(`${mode}-${w}`);
      }
    }

    await size(1360, 860);
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await setUpMilo(page, 'Quick');
    await page.getByLabel('Project statement').fill('Build a small tip calculator that splits a bill between friends.');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    const rail = page.getByRole('group', { name: 'Project actions' });
    await expect(rail.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 20_000 });
    for (const open of [false, true]) {
      if (open) await rail.getByRole('button', { name: 'Progress' }).click();
      await page.mouse.move(600, 420);
      for (const [w, h] of WINDOWS) {
        await size(w, h);
        const where = `Milo at ${w}, panel ${open ? 'open' : 'closed'}`;
        // Where the panel lies over the scene there is no free space beside it.
        const beside = !open || (await page.evaluate(() => document.querySelector('.auto-side')!.getBoundingClientRect().left >= document.querySelector('.milo-main')!.getBoundingClientRect().right - 2));
        if (!beside) {
          await shot(`Milo-${w}-open`);
          continue;
        }
        const now = () => look(page, '.milo-main', '.milo-line, .agent-says, .agent-name');
        await expect.poll(async () => Math.abs((await now()).form ?? 999), { message: `${where}: the box is in the middle` }).toBeLessThan(4);
        await expect.poll(async () => Math.abs((await now()).card ?? 999), { message: `${where}: the card is in the middle` }).toBeLessThan(4);
        if (w >= 1360) await expect.poll(async () => Math.abs((await now()).modes ?? 999), { message: `${where}: under Chat, Work and Milo` }).toBeLessThan(4);
        // He says something new every few seconds, and never over a button.
        for (let n = 0; n < 8; n++) {
          const seen = await now();
          expect(seen.covered, where).toEqual([]);
          expect(seen.outside, where).toEqual([]);
          await page.waitForTimeout(350);
        }
        await shot(`Milo-${w}-${open ? 'open' : 'closed'}`);
      }
    }

    // A button stretches to its name, and nothing else moves for it.
    await size(1360, 860);
    const stop = rail.getByRole('button', { name: 'Stop' });
    const pause = rail.getByRole('button', { name: 'Pause' });
    await page.mouse.move(700, 400);
    await page.waitForTimeout(400);
    const [before, still] = [(await pause.boundingBox())!, (await stop.boundingBox())!];
    expect(before.width).toBeCloseTo(before.height, 0);
    await pause.hover();
    await expect.poll(async () => (await pause.boundingBox())!.width).toBeGreaterThan(before.width + 30);
    await page.waitForTimeout(400);
    await shot('Milo-stretched');
    expect(await stop.boundingBox()).toEqual(still);
    await page.mouse.move(700, 400);
    await expect.poll(async () => (await pause.boundingBox())!.width).toBeCloseTo(before.width, 0);
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true });
  }
});

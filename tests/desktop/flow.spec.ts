import { test, expect, type Locator, type Page } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, launch } from './helpers';
import { openPage, pickTheme, themePreset } from '../support/ui';

const out = 'evidence/local/0110/flow';

/** Every frame of a moment: what `look` says, from the click until it has been quiet for a while. */
const frames = <T>(page: Page, look: string, click: string) =>
  page.evaluate(async ([look, click]) => {
    const see = new Function(`return (${look})`)();
    const seen: unknown[] = [];
    (document.querySelector(click) as HTMLElement).click();
    const start = performance.now();
    while (performance.now() - start < 900) {
      await new Promise(requestAnimationFrame);
      seen.push(see());
    }
    return seen;
  }, [look, click] as const) as Promise<T[]>;

test('switches squash and stretch, the highlight glides, and with reduced motion everything is simply there', async () => {
  test.setTimeout(90_000);
  await mkdir(out, { recursive: true });
  const data = await mkdtemp(path.join(tmpdir(), 'milo-flow-'));
  const app = await launch(data);
  try {
    const page = await app.firstWindow();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(page.getByRole('heading', { name: 'New chat' })).toBeVisible();

    // From Chat to Work: one highlight on its way, under the words. Its front reaches the new choice while its back still
    // holds the old one, then the back follows, and in the end nothing is left of it.
    type Way = { first: number; last: number; hidden: string; count: number };
    const glides = (group: string, side: 'x' | 'y') => `() => { const g = document.querySelector('${group}'), l = g.querySelector('.glide'); if (!l) return null; const a = l.getBoundingClientRect(), b = g.getBoundingClientRect(); return { first: a.${side} - b.${side}, last: a.${side} + a.${side === 'x' ? 'width' : 'height'} - b.${side}, hidden: l.getAttribute('aria-hidden'), count: g.querySelectorAll('.glide').length }; }`;
    const place = (item: Locator, group: string, side: 'x' | 'y') =>
      item.evaluate((el, [group, side]) => {
        const a = el.getBoundingClientRect(), b = el.closest(group)!.getBoundingClientRect();
        return { first: a[side as 'x'] - b[side as 'x'], last: a[side as 'x'] + (side === 'x' ? a.width : a.height) - b[side as 'x'] };
      }, [group, side] as const);
    /** Moves the highlight and checks how it stretches: `forward` is to the right or down. */
    const stretches = async (group: string, side: 'x' | 'y', from: Locator, to: Locator, forward: boolean) => {
      const [a, b] = [await place(from, group, side), await place(to, group, side)];
      await to.evaluate((el) => el.setAttribute('data-next', ''));
      const way = (await frames<Way | null>(page, glides(group, side), `${group} [data-next]`)).filter((f) => f !== null);
      await page.evaluate(() => document.querySelectorAll('[data-next]').forEach((el) => el.removeAttribute('data-next')));
      expect(way.length).toBeGreaterThan(6);
      expect(way.every((f) => f.count === 1 && f.hidden === 'true')).toBe(true);
      const front = (f: Way) => Math.abs(forward ? f.last - b.last : f.first - b.first);
      const back = (f: Way) => Math.abs(forward ? f.first - a.first : f.last - a.last);
      const arrived = way.findIndex((f) => front(f) < 2);
      expect(arrived, 'the front gets there').toBeGreaterThan(0);
      // Until the front is there, the back has not moved; after that the front stays, and the back comes.
      for (const f of way.slice(0, arrived)) expect(back(f)).toBeLessThan(1.5);
      for (const f of way.slice(arrived)) expect(front(f)).toBeLessThan(2);
      expect(back(way.at(-1)!)).toBeGreaterThan(Math.abs(forward ? b.first - a.first : a.last - b.last) - 12);
      await expect(page.locator('.glide')).toHaveCount(0);
    };
    const mode = page.getByRole('group', { name: 'Milo interface mode' });
    const chat = mode.getByRole('button', { name: 'Chat', exact: true });
    const work = mode.getByRole('button', { name: 'Work', exact: true });
    await expect(work).toHaveAttribute('aria-pressed', 'false');
    await stretches('.interface-mode', 'x', chat, work, true);
    await expect(work).toHaveAttribute('aria-pressed', 'true');
    await stretches('.interface-mode', 'x', work, chat, false);
    await expect(chat).toHaveAttribute('aria-pressed', 'true');

    // The same up and down.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const [general, memory] = ['General', 'Memory'].map((name) => page.locator('.settings-categories').getByRole('button', { name, exact: true }));
    await general.click();
    await page.waitForTimeout(800);
    await stretches('.settings-categories', 'y', general, memory, true);
    await stretches('.settings-categories', 'y', memory, general, false);

    // The next click goes on from wherever it is, without a jump.
    const jumps = await page.evaluate(async () => {
      const group = document.querySelector('.settings-categories')!;
      const buttons = [...group.querySelectorAll('button')];
      const seen: number[][] = [];
      buttons[3].click();
      for (let i = 0, start = performance.now(); performance.now() - start < 900; i++) {
        await new Promise(requestAnimationFrame);
        if (i === 5) buttons[0].click();
        const l = group.querySelector('.glide')?.getBoundingClientRect();
        if (l) seen.push([l.top, l.bottom, performance.now()]);
      }
      return seen.slice(1).map((now, i) => Math.max(Math.abs(now[0] - seen[i][0]), Math.abs(now[1] - seen[i][1])) / Math.max(1, (now[2] - seen[i][2]) / 16.7));
    });
    expect(jumps.length).toBeGreaterThan(8);
    expect(Math.max(...jumps)).toBeLessThan(90);

    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'General', exact: true }).click();
    await openPage(page, 'Conversation behavior');
    // Pages of the settings that are not open are there too, but hidden.
    await page.locator('input[role="switch"]:visible').first().evaluate((el) => el.setAttribute('data-try', ''));
    const knob = `() => { const s = getComputedStyle(document.querySelector('[data-try]'), '::after'); return [s.width, s.height, s.left].map(parseFloat); }`;
    const toggle = page.locator('[data-try]');
    for (const on of [!(await toggle.isChecked()), await toggle.isChecked()]) {
      const seen = await frames<[number, number, number]>(page, knob, '[data-try]');
      await expect(toggle).toBeChecked({ checked: on });
      const [, end] = [seen[0], seen.at(-1)!];
      expect(end[0]).toBeCloseTo(end[1], 1);
      // Long and flat on the way, pressed together and tall at the wall, round in the end, and always inside the switch.
      expect(Math.max(...seen.map(([w, h]) => w / h))).toBeGreaterThan(1.5);
      expect(Math.min(...seen.map(([w, h]) => w / h))).toBeLessThan(0.85);
      expect(Math.min(...seen.map(([, , left]) => left))).toBeGreaterThan(-0.5);
      expect(Math.max(...seen.map(([w, , left]) => left + w))).toBeLessThan(46.5);
      expect(Math.max(...seen.map(([, h]) => h))).toBeLessThan(26.5);
    }

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true');
    const still = await frames<number[]>(page, knob, '[data-try]');
    expect(new Set(still.slice(2).map(String)).size).toBe(1);
    await page.getByRole('button', { name: 'Milo home', exact: true }).click();
    await expect(mode).toBeVisible();
    expect((await frames(page, glides('.interface-mode', 'x'), '.interface-mode button:nth-of-type(2)')).filter(Boolean)).toEqual([]);
  } finally {
    await closeMilo(app);
    await rm(data, { recursive: true, force: true });
  }
});

test('presets have one, two or three tones, and Milo’s icon takes their colours', async () => {
  test.setTimeout(120_000);
  await mkdir(out, { recursive: true });
  const data = await mkdtemp(path.join(tmpdir(), 'milo-tones-'));
  const app = await launch(data);
  try {
    const page = await app.firstWindow();
    const icons = () => (existsSync(path.join(data, 'icon')) ? readdirSync(path.join(data, 'icon')) : []);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Appearance', exact: true }).click();
    expect(icons()).toEqual([]);
    const studio = async () => page.evaluate(async () => ((await (window as any).milo.invoke('snapshot', undefined)).value.preferences.themeStudio));
    for (const [group, name, mode, tones] of [['Two tones', 'Berry', 'dual', 2], ['One tone', 'Sky', 'single', 1], ['Three tones', 'Sunset', 'triple', 3]] as const) {
      const before = icons();
      const was = await studio();
      await page.getByRole('button', { name: /^Number of tones: / }).click();
      await page.getByRole('option', { name: group }).click();
      // Only looking at the presets of another number changes nothing yet.
      await expect(themePreset(page, 'Choose one')).toBeVisible();
      expect(await studio()).toEqual(was);
      await page.getByRole('button', { name: /^Theme preset: / }).click();
      const list = page.getByRole('listbox', { name: 'Theme preset' });
      await expect(list.getByRole('option').first()).toBeVisible();
      expect(await list.getByRole('option').evaluateAll((all) => all.map((o) => o.querySelectorAll('.palette-swatches i').length))).toEqual(Array(await list.getByRole('option').count()).fill(tones));
      await page.screenshot({ path: `${out}/themes-${tones}.png`, animations: 'disabled' });
      await list.getByRole('option', { name }).click();
      await expect(themePreset(page, name)).toBeVisible();
      await expect.poll(async () => (await studio())?.accentMode).toBe(mode);
      await expect.poll(() => icons().length === 1 && icons()[0] !== before[0]).toBe(true);
      await page.screenshot({ path: `${out}/settings-${name.toLowerCase()}.png`, animations: 'disabled' });
    }
    // Nothing on the page is painted with a gradient, apart from hard edges in the tool panel.
    expect(await page.evaluate(() => [...document.querySelectorAll('*')].filter((el) => /gradient/.test(getComputedStyle(el).backgroundImage)).map((el) => el.className))).toEqual([]);
    await pickTheme(page, 'Three tones', 'Milo');
    await expect.poll(icons).toEqual([]);
    // One's own colours start with the ones in use.
    const custom = page.getByRole('button', { name: 'Custom', exact: true });
    await custom.click();
    await expect.poll(async () => (await studio()).palette).toBe('custom');
    await expect(page.getByLabel('Primary accent color')).toBeVisible();
    await page.getByRole('button', { name: 'Back to the list', exact: true }).click();
    await expect(custom).toHaveAttribute('aria-pressed', 'true');
    await expect(themePreset(page, 'Choose one')).toBeVisible();
    await page.screenshot({ path: `${out}/themes-custom.png`, animations: 'disabled' });
  } finally {
    await closeMilo(app);
    await rm(data, { recursive: true, force: true });
  }
});

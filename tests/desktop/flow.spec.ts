import { test, expect, type Page } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, launch } from './helpers';
import { openPage } from '../support/ui';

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

    // From Chat to Work: one highlight on its way, under the words, and then nothing is left of it.
    const glides = `() => { const g = document.querySelector('.interface-mode'), l = g.querySelector('.glide'); return l && { x: l.getBoundingClientRect().left - g.getBoundingClientRect().left, hidden: l.getAttribute('aria-hidden'), count: g.querySelectorAll('.glide').length }; }`;
    const mode = page.getByRole('group', { name: 'Milo interface mode' });
    const work = mode.getByRole('button', { name: 'Work', exact: true });
    await expect(work).toHaveAttribute('aria-pressed', 'false');
    const way = (await frames<{ x: number; hidden: string; count: number } | null>(page, glides, '.interface-mode button:nth-of-type(2)')).filter((f) => f !== null);
    expect(way.length).toBeGreaterThan(4);
    expect(way.every((f) => f.count === 1 && f.hidden === 'true')).toBe(true);
    const target = await work.evaluate((el) => el.getBoundingClientRect().left - el.parentElement!.getBoundingClientRect().left);
    expect(way[0].x).toBeLessThan(target / 2);
    expect(Math.abs(way.at(-1)!.x - target)).toBeLessThan(8);
    await expect(work).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.glide')).toHaveCount(0);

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
    expect((await frames(page, glides, '.interface-mode button:nth-of-type(1)')).filter(Boolean)).toEqual([]);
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
      const button = page.getByRole('group', { name: group }).getByRole('button', { name: `${name} palette`, exact: true });
      await expect(button.locator('.palette-swatches i')).toHaveCount(tones);
      const before = icons();
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(async () => (await studio())?.accentMode).toBe(mode);
      await expect.poll(() => icons().length === 1 && icons()[0] !== before[0]).toBe(true);
      await page.screenshot({ path: `${out}/settings-${name.toLowerCase()}.png`, animations: 'disabled' });
    }
    // Nothing on the page is painted with a gradient, apart from hard edges in the tool panel.
    expect(await page.evaluate(() => [...document.querySelectorAll('*')].filter((el) => /gradient/.test(getComputedStyle(el).backgroundImage)).map((el) => el.className))).toEqual([]);
    await page.getByRole('button', { name: 'Milo palette', exact: true }).click();
    await expect.poll(icons).toEqual([]);
  } finally {
    await closeMilo(app);
    await rm(data, { recursive: true, force: true });
  }
});

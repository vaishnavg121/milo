import { expect, test, type Page } from '@playwright/test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { defaultStudio, palettes, type ThemeStudio } from '../../src/shared/appearance';
import { closeMilo, launch } from './helpers';

const out = 'evidence/local/0110/text-contrast';
const colors = (id: string) => [...palettes.find((p) => p.id === id)!.colors] as ThemeStudio['colors'];
/** The default look, and the hardest ones: the brightest moving background on black, and light. */
const THEMES: [string, Partial<ThemeStudio>][] = [
  ['aurora-dark', {}],
  ['sunset-black', { base: 'black', palette: 'sunset', colors: colors('sunset'), glass: 'frosted', gradientIntensity: 100 }],
  ['arctic-light', { base: 'light', palette: 'arctic', colors: colors('arctic'), gradientIntensity: 100 }],
];

/** Every visible text on the page that is smaller than 11px or has too little contrast with what may lie behind it. */
const problems = (page: Page) =>
  page.evaluate(() => {
    type Rgba = [number, number, number, number];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const pen = canvas.getContext('2d', { willReadFrequently: true })!;
    const seen = new Map<string, Rgba>();
    const parse = (css: string): Rgba => {
      let value = seen.get(css);
      if (!value) {
        pen.clearRect(0, 0, 1, 1);
        pen.fillStyle = css;
        pen.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
        seen.set(css, (value = [r, g, b, a / 255]));
      }
      return value;
    };
    const over = (top: Rgba, under: Rgba, alpha = top[3]): Rgba => [0, 1, 2].map((i) => top[i] * alpha + under[i] * (1 - alpha)).concat(1) as Rgba;
    const light = (c: Rgba) => [0.2126, 0.7152, 0.0722].reduce((n, w, i) => n + w * ((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))(c[i] / 255), 0);
    const contrast = (a: Rgba, b: Rgba) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
    const root = getComputedStyle(document.documentElement);
    const bg = parse(root.getPropertyValue('--bg'));
    const ambient = Number(root.getPropertyValue('--gradient-opacity'));
    const behind = [bg, ...['--accent', '--accent-2', '--accent-3'].map((name) => over(parse(root.getPropertyValue(name)), bg, ambient))];
    const found = new Set<string>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode()); ) {
      const element = node.parentElement!;
      if (!node.textContent!.trim() || element.closest('.ambient-background, .monaco-editor, .xterm, .theme-preview, .katex-mathml, svg, option')) continue;
      const style = getComputedStyle(element);
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      if (box.width < 2 || box.height < 2 || style.visibility !== 'visible' || !element.checkVisibility({ opacityProperty: true })) continue;
      const layers: Rgba[] = [];
      let opacity = 1;
      let painted = false;
      for (let e: HTMLElement | null = element; e && e !== document.body; e = e.parentElement) {
        const s = getComputedStyle(e);
        opacity *= Number(s.opacity);
        // Text on a picture or gradient of its own is judged by eye.
        if (s.backgroundImage !== 'none') painted = true;
        const color = parse(s.backgroundColor);
        if (color[3]) layers.unshift(color);
        if (color[3] === 1) break;
      }
      if (painted) continue;
      const color = parse(style.color);
      const disabled = Boolean(element.closest(':disabled, [aria-disabled="true"]'));
      const worst = Math.min(
        ...behind.map((base) => {
          const under = layers.reduce((below, layer) => over(layer, below), base);
          return contrast(over(color, under, color[3] * opacity), under);
        }),
      );
      const where = `${element.tagName.toLowerCase()}${[...element.classList].map((c) => `.${c}`).join('')} in ${element.parentElement?.className || element.parentElement?.tagName}: "${node.textContent!.trim().slice(0, 40)}"`;
      if (worst < (disabled ? 2.5 : 4.4)) found.add(`contrast ${worst.toFixed(1)}${disabled ? ' (disabled)' : ''} ${where}`);
      if (parseFloat(style.fontSize) < 10.9) found.add(`size ${style.fontSize} ${where}`);
    }
    return [...found];
  });

for (const [name, studio] of THEMES)
  test(`all text is large and clear enough to read: ${name}`, async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'milo-readable-'));
    const data = path.join(root, 'data');
    await mkdir(data, { recursive: true });
    await mkdir(out, { recursive: true });
    const repo = new Repository(path.join(data, 'milo.sqlite3'));
    repo.createProject('Course notes', 'Slides and exercises', null);
    const chat = repo.createChat('Black-Scholes slides');
    repo.addRuntimeMessage(chat.id, 'user', 'Explain the slides.', { runtime: 'codex' });
    repo.addRuntimeMessage(chat.id, 'assistant', '## Summary\n\nThe price is **$100**. Use `npm test`.\n\n> A quote\n\n```ts\nconst a = "b"; // note\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |', {
      runtime: 'codex',
      toolEvents: [1, 0].map((exitCode, i) => ({ id: `c${i}`, kind: 'command', name: 'npm test', command: 'npm test', exitCode, status: exitCode ? 'failed' : 'completed', target: '', detail: 'output' })),
    });
    repo.saveSetting(`chat.runtime/${chat.id}`, 'codex');
    repo.saveSetting(`chat.activeRuntime/${chat.id}`, 'codex');
    repo.updatePreferences({ themeStudio: { ...defaultStudio, ...studio, motion: 'off' } });
    repo.close();
    const app = await launch(data);
    const all: string[] = [];
    try {
      const page = await app.firstWindow();
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 900));
      const look = async (screen: string) => {
        await page.waitForTimeout(350);
        await page.screenshot({ path: `${out}/${name}-${screen}.png`, animations: 'disabled' });
        all.push(...(await problems(page)).map((p) => `${screen}: ${p}`));
      };
      const nav = page.getByRole('navigation', { name: 'Main navigation' });
      await expect(nav).toBeVisible({ timeout: 20000 });
      await look('home');
      await page.locator('.sidebar').getByText('Black-Scholes slides').first().click();
      await expect(page.locator('.message.agent-message')).toBeVisible({ timeout: 20000 });
      await page.locator('.agent-steps > summary').click();
      await look('chat');
      await page.getByRole('button', { name: 'Side chat', exact: true }).click();
      await look('side');
      await page.getByRole('button', { name: 'Side chat', exact: true }).click();
      await page.getByRole('button', { name: 'Workspace hub', exact: true }).click();
      await look('hub');
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Work', exact: true }).click();
      await page.getByRole('button', { name: 'Tools', exact: true }).click();
      await page.getByRole('button', { name: 'Open a tool', exact: true }).click();
      await look('tools');
      await page.keyboard.press('Escape');
      await nav.getByRole('button', { name: 'Projects', exact: true }).click();
      await look('projects');
      await nav.getByRole('button', { name: 'Plugins', exact: true }).click();
      for (const tab of await page.locator('.plugins-tabs [role="tab"]').all()) {
        await tab.click();
        await look(`plugins-${(await tab.innerText()).trim().split(/\s/)[0].toLowerCase()}`);
      }
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      for (const section of await page.locator('.settings-categories button').all()) {
        await section.click();
        await look(`settings-${(await section.innerText()).trim().split(/\W/)[0].toLowerCase()}`);
      }
    } finally {
      await closeMilo(app);
      await rm(root, { recursive: true, force: true });
    }
    expect([...new Set(all)]).toEqual([]);
  });

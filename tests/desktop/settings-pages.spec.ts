// Every page of Settings on the computer, in a wide, a middle and a narrow window: nothing overlaps, is cut off or squeezed.
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultStudio } from '../../src/shared/appearance';
import { settingsAuditApp, windowSize } from '../support/auditApp';
import { layoutFaults } from '../support/layoutCheck';

const shots = process.env.MILO_SHOTS;
for (const [width, height] of [[1440, 900], [1100, 760], [920, 700]] as const)
  test(`Every page of the settings at ${width} pixels`, async () => {
    test.setTimeout(420_000);
    const { app, page } = await settingsAuditApp(`pages-${width}`);
    const found: string[] = [];
    let n = 0;
    try {
      page.setDefaultTimeout(10_000);
      if (process.env.MILO_LOOK_THEME) {
        await page.evaluate((themeStudio) => (window as any).milo.invoke('preferences.update', { themeStudio }), { ...defaultStudio, ...JSON.parse(process.env.MILO_LOOK_THEME) });
        await page.reload();
      }
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      const content = page.locator('.settings-content');
      await windowSize(app, width, height);
      await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
      const look = async (name: string) => {
        await page.waitForTimeout(450);
        await content.evaluate((el) => el.scrollTo(0, 0));
        for (let i = 0; i < 8; i++) {
          for (const f of await layoutFaults(page)) if (!found.includes(`${name}: ${f.kind} ${f.detail}`)) found.push(`${name}: ${f.kind} ${f.detail}`);
          if (shots) await page.screenshot({ path: path.join(shots, `lap-${process.env.MILO_LOOK_NAME || ''}${width}-${String(++n).padStart(3, '0')}-${name.replace(/[^a-z0-9]+/gi, '-').slice(0, 50)}.png`) });
          const more = await content.evaluate((el) => { const was = el.scrollTop; el.scrollBy(0, el.clientHeight * 0.85); return el.scrollTop - was > 4; });
          if (!more) break;
        }
      };
      const select = page.getByLabel('Settings section', { exact: true });
      const sections = await select.locator('option').evaluateAll((all) => all.map((o) => [(o as HTMLOptionElement).value, o.textContent!]));
      for (const [id, label] of sections.filter(([, l]) => !process.env.MILO_LOOK_ONLY || new RegExp(process.env.MILO_LOOK_ONLY).test(l))) {
        if (await select.isVisible()) await select.selectOption(id);
        else await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: label, exact: true }).click();
        // The list of sections or the menu, never both.
        expect(Number(await select.isVisible()) + Number(await page.getByRole('navigation', { name: 'Settings sections' }).isVisible()), label).toBe(1);
        await look(label);
        const inside = async (trail: string, depth: number) => {
          for (const row of await content.locator('.page-row:visible strong').allTextContents()) {
            await content.locator('.page-row:visible').filter({ has: page.locator('strong', { hasText: row }) }).first().click();
            await look(`${trail} - ${row}`);
            if (depth < 2) await inside(`${trail} - ${row}`, depth + 1);
            await content.getByRole('button', { name: 'Back to the list' }).click();
          }
        };
        await inside(label, 0);
      }
      if (shots) writeFileSync(path.join(shots, `laptop-faults-${width}.txt`), found.join('\n'));
      expect(found).toEqual([]);
    } finally {
      await app.close();
    }
  });

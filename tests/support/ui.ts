import type { Page } from '@playwright/test';

/** An action from the "Chat actions" menu, where everything that is not needed all the time lives. */
export async function chatAction(page: Page, name: string) {
  await page.getByRole('button', { name: 'Chat actions', exact: true }).click();
  await page.getByRole('menuitem', { name, exact: true }).click();
}

/** Opens a page inside a settings section, from wherever that section stands: `openPage(page, 'OpenCode', 'Connection')`. */
export async function openPage(page: Page, ...titles: string[]) {
  const back = page.getByRole('button', { name: 'Back to the list', exact: true });
  while (await back.isVisible()) await back.click();
  for (const title of titles)
    await page
      .locator('.page-row:visible')
      .filter({ has: page.getByText(title, { exact: true }) })
      .first()
      .click();
}

/** Picks a preset in Settings > Appearance: first how many tones, then which one. */
export async function pickTheme(page: Page, tones: 'One tone' | 'Two tones' | 'Three tones', name: string) {
  await page.getByRole('button', { name: /^Number of tones: / }).click();
  await page.getByRole('option', { name: tones }).click();
  await page.getByRole('button', { name: /^Theme preset: / }).click();
  await page.getByRole('option', { name }).click();
}
/** The button that names the preset in use. */
export const themePreset = (page: Page, name: string) => page.getByRole('button', { name: `Theme preset: ${name}`, exact: true });

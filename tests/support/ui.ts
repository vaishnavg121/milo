import { expect, type Page } from '@playwright/test';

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

/** Picks a palette in Settings > Appearance, and uses it. */
export async function pickTheme(page: Page, name: string) {
  await page.getByRole('button', { name: /^Palette: / }).click();
  await page.getByLabel('Search all palettes').fill(name);
  await page.getByRole('option', { name, exact: true }).click();
  await useLook(page);
}
/** What was picked in the small window goes over to Milo. */
export async function useLook(page: Page) {
  const use = page.getByRole('button', { name: 'Use this look', exact: true });
  if (await use.isDisabled()) return;
  await use.click();
  await expect(page.locator('html')).not.toHaveAttribute('data-spread', /./, { timeout: 8000 });
}
/** The button that names the palette in use. */
export const themePreset = (page: Page, name: string) => page.getByRole('button', { name: `Palette: ${name}`, exact: true });

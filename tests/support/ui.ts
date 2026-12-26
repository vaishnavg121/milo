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

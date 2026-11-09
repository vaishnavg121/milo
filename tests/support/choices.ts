import { expect, type Locator } from '@playwright/test';
export async function choose(scope: Locator, label: string, value: string) {
  await scope.getByLabel(label, { exact: true }).click();
  await scope
    .page()
    .getByRole('listbox', { name: label, exact: true })
    .locator(`[role=option][data-value="${value}"]`)
    .click();
  await scope
    .page()
    .getByRole('dialog', { name: 'OpenCode selection', exact: true })
    .getByRole('button', { name: 'Apply selection', exact: true })
    .click();
}
export async function expectChoices(scope: Locator, label: string, values: string[]) {
  await scope.getByLabel(label, { exact: true }).click();
  const options = scope
    .page()
    .getByRole('listbox', { name: label, exact: true })
    .getByRole('option');
  await expect(options).toHaveCount(values.length);
  for (let i = 0; i < values.length; i++) await expect(options.nth(i)).toContainText(values[i]);
  await scope.page().keyboard.press('Escape');
}

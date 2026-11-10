import { expect, type Locator } from '@playwright/test';
export async function openConfiguration(scope: Locator, step: 'agent' | 'effort') {
  const chip = scope.getByRole('button', { name: 'Choose OpenCode model', exact: true });
  await expect(chip).toBeEnabled();
  const provider = await chip.getAttribute('data-provider'),
    model = await chip.getAttribute('data-model'),
    agent = await chip.getAttribute('data-agent');
  await chip.click();
  const pop = scope.page().getByRole('dialog', { name: 'OpenCode selection', exact: true });
  await pop
    .locator('.selection-options button')
    .filter({ has: pop.page().locator('[aria-label="Selected provider"]') })
    .click();
  await pop.getByLabel('Search OpenCode models').fill(model || '');
  await pop.getByRole('option', { name: `${provider}/${model}`, exact: true }).click();
  if (step === 'effort') await pop.locator(`[role=option][data-value="${agent}"]`).click();
  return pop;
}
export async function choose(scope: Locator, label: string, value: string) {
  const step = label === 'OpenCode agent' ? 'agent' : 'effort';
  const chip = scope.getByRole('button', { name: 'Choose OpenCode model', exact: true });
  await expect(chip).toBeEnabled();
  const variant = await chip.getAttribute('data-variant');
  const pop = await openConfiguration(scope, step);
  await pop
    .getByRole('listbox', { name: label, exact: true })
    .locator(`[role=option][data-value="${value}"]`)
    .click();
  if (step === 'agent') {
    const previous = pop.locator(`[role=option][data-value="${variant || ''}"]`);
    await (
      (await previous.count()) ? previous : pop.locator('[role=option][data-value=""]')
    ).click();
  }
  await expect(chip).toHaveAttribute(step === 'agent' ? 'data-agent' : 'data-variant', value);
  await expect(chip).toBeEnabled();
}
export async function expectChoices(scope: Locator, label: string, values: string[]) {
  const pop = await openConfiguration(scope, label === 'OpenCode agent' ? 'agent' : 'effort');
  const options = pop.getByRole('listbox', { name: label, exact: true }).getByRole('option');
  await expect(options).toHaveCount(values.length);
  for (let i = 0; i < values.length; i++) await expect(options.nth(i)).toContainText(values[i]);
  await scope.page().keyboard.press('Escape');
}

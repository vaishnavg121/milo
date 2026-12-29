import { expect, type Locator, type Page } from '@playwright/test';

/** The window of a model button, on its first page: who offers the models. */
export async function openPicker(chip: Locator) {
  const picker = chip.page().getByRole('dialog', { name: 'Choose model', exact: true });
  await expect(chip).toBeVisible();
  // A runtime switch can transfer an open picker to the new trigger.
  await expect(async () => {
    if ((await chip.getAttribute('aria-expanded')) === 'false') await chip.click({ timeout: 2000 });
    await expect(chip).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 });
    await expect(picker).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10000 });
  return picker;
}
/** The models of whoever is in use. OpenCode without a model has none of its own, and stays on the first page. */
export async function openCliModelPicker(chip: Locator) {
  const picker = await openPicker(chip);
  const back = picker.getByRole('button', { name: 'Back', exact: true });
  if ((await back.isVisible()) || ((await chip.getAttribute('data-model')) === '' && !/Antigravity/.test((await chip.getAttribute('aria-label')) || ''))) return picker;
  await picker.locator('.step-row[aria-current]').click({ timeout: 40_000 });
  await expect(back).toBeVisible();
  return picker;
}
/** The first page again. */
export async function toProviders(picker: Locator) {
  const back = picker.getByRole('button', { name: 'Back', exact: true });
  if (await back.isVisible()) await back.click();
  await expect(picker.getByText('Choose a provider', { exact: true })).toBeVisible();
}
/** Takes a model of the open page, with its own thinking level, or with the one that is named. */
export async function takeModel(picker: Locator, name: string | RegExp, level?: string) {
  await picker.getByRole('option', { name }).first().click({ timeout: 40_000 });
  const levels = picker.getByRole('listbox', { name: 'Thinking level' });
  // A model without levels is taken right away, and the window closes.
  if (await levels.isVisible().catch(() => false)) {
    if (level) await levels.getByRole('option', { name: level, exact: true }).click();
    else await picker.getByRole('button', { name: /^Use / }).click();
  }
}
export async function openConfiguration(scope: Locator, _step: 'effort') {
  const pop = await openCliModelPicker(scope.getByRole('button', { name: 'Choose OpenCode model', exact: true }));
  await expect(pop.getByRole('listbox', { name: 'Thinking level' })).toBeVisible();
  return pop;
}
export async function choose(scope: Locator, label: string, value: string) {
  const chip = scope.getByRole('button', { name: 'Choose OpenCode model', exact: true });
  if (label === 'OpenCode agent') {
    await scope.page().evaluate(async (value) => {
      const ws = await window.milo.invoke('workspace.state', undefined);
      if (!ws.ok || !ws.value.activeId) throw Error('Workspace missing');
      const workspaceId = ws.value.activeId;
      const result = await window.milo.invoke('agent.state', { workspaceId });
      if (!result.ok || !result.value?.selected) throw Error('Connected session missing');
      const { id, providerId, modelId, variantId } = result.value.selected;
      const configured = await window.milo.invoke('agent.configure', {
        workspaceId,
        id,
        providerId,
        modelId,
        agentId: value,
        variantId,
      });
      if (!configured.ok) throw Error(configured.error);
    }, value);
    await expect(chip).toHaveAttribute('data-agent', value);
    return;
  }
  if (value === '' && (await chip.getAttribute('data-variant')) === '') return;
  const pop = await openConfiguration(scope, 'effort');
  await pop.locator(`[role=option][data-value="${value}"]`).click();
  await expect(chip).toHaveAttribute('data-variant', value);
  await closePicker(pop);
}

/** Wait until a control stops moving (two equal positions in a row), then return where it is. */
export async function settledBox(target: Locator) {
  let last = '';
  await expect(async () => {
    const now = JSON.stringify(await target.boundingBox());
    const same = now === last;
    last = now;
    expect(same && now !== 'null').toBe(true);
  }).toPass({ intervals: [100], timeout: 10000 });
  return (await target.boundingBox())!;
}

/**
 * Gives the conversation to another agent from its open "Choose model" window: the agent, and then its first model. For
 * OpenCode that is the first free service. Closes the window at the end, unless a conversation with messages asks first
 * what to hand over.
 */
export async function pickAgent(picker: Locator, name: string, handoff = false) {
  const page = picker.page();
  await expect(picker).toBeVisible();
  const chip = page.getByRole('button', { name: `Choose ${name} model`, exact: true }).first();
  await toProviders(picker);
  const agent = name === 'OpenCode' ? picker.getByRole('group', { name: 'Free models', exact: true }).locator('.step-row').first() : picker.getByRole('button', { name, exact: true });
  if (name === 'Antigravity' && !(await agent.isVisible())) await picker.getByRole('button', { name: 'Other providers' }).click();
  if ((await agent.getAttribute('aria-current')) !== 'true') {
    await agent.click({ timeout: 20_000 });
    if (name === 'Antigravity') await picker.getByRole('button', { name: 'Set up Antigravity', exact: true }).click();
    else {
      const models = picker.getByRole('option');
      await expect(models.first()).toBeVisible({ timeout: 40_000 });
      // The stand-ins' usual one, where there is one.
      await takeModel(picker, (await picker.getByRole('option', { name: 'Stub Model' }).count()) ? 'Stub Model' : /./);
    }
    if (handoff) return;
    await expect(chip).toBeVisible({ timeout: 20_000 });
  }
  await closePicker(picker);
}
export async function closePicker(picker: Locator) {
  await expect(async () => {
    if (await picker.isVisible()) await picker.page().keyboard.press('Escape');
    await expect(picker).toBeHidden({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
}

/** Sets up a project in Milo mode: the way, then the popup, up to the message box for the project itself. */
export async function setUpMilo(page: Page, way: 'Discuss first' | 'Quick' = 'Discuss first', look?: (dialog: Locator) => Promise<void>) {
  await page.getByRole('group', { name: 'How Milo starts' }).getByRole('button', { name: way }).click();
  const dialog = page.getByRole('dialog', { name: 'Set up your project' });
  // An OpenCode installed on this computer would use a real provider, so it stays out.
  const own = dialog.getByRole('radio', { name: 'Only Codex and Claude' });
  if (await own.isVisible()) await own.check();
  await look?.(dialog);
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByLabel('Project statement')).toBeVisible();
}

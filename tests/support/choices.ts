import { expect, type Locator, type Page } from '@playwright/test';

export async function openCliModelPicker(chip: Locator) {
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
 * Gives the conversation to another agent from its open "Choose model" window: a click on the agent only shows its
 * models, and the first of them (or "Set up …", without any) moves the conversation there. Closes the window at the
 * end, unless a conversation with messages asks first what to hand over.
 */
export async function pickAgent(picker: Locator, name: string, handoff = false) {
  const page = picker.page();
  const agent = picker.getByRole('button', { name, exact: true });
  if ((await agent.getAttribute('aria-pressed')) !== 'true') {
    await agent.click();
    const take = picker.getByRole('listbox', { name: `${name} models` }).getByRole('option').or(picker.getByRole('button', { name: `Set up ${name}`, exact: true })).first();
    await take.click({ timeout: 40_000 });
    if (handoff) return;
    await expect(page.getByRole('button', { name: `Choose ${name} model`, exact: true }).first()).toBeVisible({ timeout: 20_000 });
  }
  await closePicker(picker);
}
/** Choosing a model with thinking levels leaves the window open for them. */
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

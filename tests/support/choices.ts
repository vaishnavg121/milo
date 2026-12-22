import { expect, type Locator } from '@playwright/test';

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
  await scope.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
  const pop = scope.page().getByRole('dialog', { name: 'Choose model', exact: true });
  await pop.getByRole('button', { name: /^Thinking ·/ }).click();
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

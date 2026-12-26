// Skills in Milo mode, from the search to the agent's own prompt, and their page in Settings. The CLIs, skills.sh
// and GitHub are stand-ins; nothing leaves this computer.
import { expect, test, _electron as electron, type ElectronApplication } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment, miloUnderTest } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { fakeSkills, skillFile } from '../support/fakeSkills';
import { openPage } from '../support/ui';

const shots = process.env.MILO_SHOTS;

/** Milo's own requests go to the stand-in. Every address it knows is answered before the app asks. */
async function standIn(app: ElectronApplication) {
  const web = fakeSkills(
    { 'receipt design': [{ name: 'receipt-look', source: 'paper-studio/skills', installs: 48210 }, { name: 'number-care', source: 'ledger/agent-skills', installs: 9120 }] },
    {
      'paper-studio/skills': { 'skills/receipt-look/SKILL.md': skillFile('receipt-look', 'Lay out amounts, totals and small print the way good printed receipts do. Use for bills, invoices and price lists.', '# Align\nRECEIPT GUIDE. Amounts share one right edge.\n\n# Weight\nOnly the total is bold.'), 'skills/receipt-look/reference/type.md': '# Type\nTabular figures.' },
      'ledger/agent-skills': { 'number-care/SKILL.md': skillFile('number-care', 'Round, split and add money without losing a cent.', 'NUMBER GUIDE. Count in cents.'), 'number-care/scripts/check.js': 'process.exit(0)' },
    },
  );
  const urls = ['https://skills.sh/api/search?q=receipt%20design&limit=20'];
  for (const [repo, files] of [['paper-studio/skills', ['skills/receipt-look/SKILL.md', 'skills/receipt-look/reference/type.md']], ['ledger/agent-skills', ['number-care/SKILL.md', 'number-care/scripts/check.js']]] as const)
    urls.push(`https://api.github.com/repos/${repo}/git/trees/HEAD?recursive=1`, ...files.map((f) => `https://raw.githubusercontent.com/${repo}/HEAD/${f}`));
  await app.evaluate(({ net }, known) => {
    const real = net.fetch.bind(net);
    net.fetch = (async (url: string, init: RequestInit) => (/^https?:/.test(String(url)) ? new Response(known[String(url)]?.body ?? '', { status: known[String(url)]?.status ?? 404 }) : real(url, init))) as typeof net.fetch;
  }, Object.fromEntries(urls.map((u) => [u, web.answer(u)])));
}

test('skills: found while talking, read and switched in the plan, given to the right step, kept in Settings', async () => {
  test.setTimeout(100_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-skills-'));
  const project = path.join(root, 'tip calculator');
  const mine = path.join(root, 'my skills');
  await mkdir(project, { recursive: true });
  await mkdir(path.join(mine, 'house-style'), { recursive: true });
  await writeFile(path.join(mine, 'house-style', 'SKILL.md'), skillFile('house-style', 'How our own pages look.'));
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true, autoDelay: 200 }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: [], loggedIn: true, autoDelay: 200 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env });
  try {
    const page = await app.firstWindow();
    const choose = (folder: string) => app.evaluate(({ dialog }, f) => void (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] })), folder);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
    await standIn(app);
    await choose(project);
    await page.evaluate(async () => void (await (window as any).milo.invoke('workspace.open', {})));
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await expect(page.getByLabel('Look online for skills that fit')).toHaveValue('on');
    await page.getByLabel('Project statement').fill('A tip calculator for a table of friends, with skills.');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    const ask = page.getByRole('dialog');
    await ask.getByRole('button', { name: 'Next' }).click();
    const openCode = ask.getByRole('checkbox', { name: /OpenCode’s free models may help/ });
    if (await openCode.isVisible()) await openCode.uncheck();
    await ask.getByRole('button', { name: 'Next' }).click();
    await expect(ask.getByRole('checkbox', { name: /Look online for skills/ })).toBeChecked();
    if (shots) await page.waitForTimeout(600);
    if (shots) await page.screenshot({ path: path.join(shots, 'skills-start.png') });
    await ask.getByRole('button', { name: 'Start the talk' }).click();
    await page.getByRole('button', { name: 'Show me the plan' }).click({ timeout: 30_000 });
    const skills = page.getByRole('region', { name: 'The plan' }).getByRole('group', { name: 'Skills' });
    await skills.getByRole('button', { name: 'Read receipt-look' }).scrollIntoViewIfNeeded({ timeout: 30_000 });
    const receipt = skills.getByRole('listitem').filter({ hasText: 'Amounts line up like on a real receipt.' });
    await expect(receipt).toContainText('Found online, paper-studio/skills, 48,210 installs');
    await expect(receipt).toContainText('For “Split the bill”');
    await expect(skills.getByRole('checkbox', { name: /Agents may also use its script/ })).not.toBeChecked();
    if (shots) {
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(shots, 'skills-plan.png') });
    }
    await receipt.getByRole('button', { name: 'Read receipt-look' }).click();
    const reader = page.getByRole('dialog', { name: 'receipt-look' });
    await expect(reader).toContainText('RECEIPT GUIDE. Amounts share one right edge.');
    if (shots) await page.waitForTimeout(600);
    if (shots) await page.screenshot({ path: path.join(shots, 'skills-read.png') });
    await page.keyboard.press('Escape');
    await expect(reader).toHaveCount(0);
    await skills.getByRole('switch', { name: 'Use number-care' }).click();
    await expect(skills.getByRole('switch', { name: 'Use number-care' })).not.toBeChecked();
    expect(existsSync(path.join(project, '.milo', 'skills'))).toBe(false);
    await page.getByRole('button', { name: 'Approve and build' }).click();
    await page.getByRole('button', { name: 'Progress', exact: true }).click();
    const steps = page.locator('.auto-steps');
    await expect(page.locator('.auto-status')).toContainText('Ready to try', { timeout: 60_000 });
    if (!(await steps.isVisible())) await page.getByRole('button', { name: 'Progress', exact: true }).click();
    await steps.getByText('Split the bill', { exact: true }).click();
    await expect(steps.getByText('Skill: receipt-look')).toBeVisible();
    const prompts = [fakes.codexDir, fakes.claudeDir].map((d) => path.join(d, 'inputs.txt')).filter(existsSync).flatMap((f) => readFileSync(f, 'utf8').split(/^=== .*$/m));
    expect(prompts.filter((p) => p.includes('RECEIPT GUIDE') && p.includes('BUILD split')).length).toBeGreaterThan(0);
    expect(prompts.filter((p) => p.includes('RECEIPT GUIDE') && p.includes('BUILD tip'))).toHaveLength(0);
    expect(prompts.filter((p) => p.includes('NUMBER GUIDE'))).toHaveLength(0);

    await page.getByRole('button', { name: 'Close progress' }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.getByLabel('Settings sections').getByRole('button', { name: 'AI & Agents' }).click();
    await openPage(page, 'Skills');
    const part = page.locator('#skills');
    await expect(part.getByRole('list', { name: 'Approved in a plan' })).toContainText('receipt-look');
    await expect(part).not.toContainText('number-care');
    await choose(mine);
    await part.getByRole('button', { name: 'Add a folder' }).click();
    await expect(part.getByRole('list', { name: 'Yours' })).toContainText('How our own pages look.');
    if (shots) await page.waitForTimeout(600);
    if (shots) await page.screenshot({ path: path.join(shots, 'skills-settings.png') });
    await part.getByRole('switch', { name: 'Agents may use house-style' }).click();
    await expect(part.getByRole('switch', { name: 'Agents may use house-style' })).not.toBeChecked();
    await part.getByRole('button', { name: 'Remove receipt-look' }).click();
    await expect(part.getByRole('list', { name: 'Approved in a plan' })).not.toContainText('receipt-look');
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

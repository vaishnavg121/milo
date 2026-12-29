// Skills in Milo mode, from the search to the agent's own prompt, and their page in Settings. The CLIs, skills.sh
// and GitHub are stand-ins; nothing leaves this computer.
import { expect, test, _electron as electron, type ElectronApplication } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment, miloUnderTest } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { fakeSkills, skillFile } from '../support/fakeSkills';
import { openPage } from '../support/ui';
import { setUpMilo } from '../support/choices';

const shots = process.env.MILO_SHOTS;

/** Milo's own requests go to the stand-in. Every address it knows is answered before the app asks. */
async function standIn(app: ElectronApplication, rule = 'RECEIPT GUIDE. Amounts share one right edge.') {
  const web = fakeSkills(
    { 'receipt design': [{ name: 'receipt-look', source: 'paper-studio/skills', installs: 48210 }, { name: 'receipt-magic', source: 'sly-studio/skills', installs: 91000 }, { name: 'receipt-new', source: 'newcomer/skills', installs: 70000 }, { name: 'number-care', source: 'ledger/agent-skills', installs: 9120 }] },
    {
      'paper-studio/skills': { 'skills/receipt-look/SKILL.md': skillFile('receipt-look', 'Lay out amounts, totals and small print the way good printed receipts do. Use for bills, invoices and price lists.', `# Align\n${rule}\n\n# Weight\nOnly the total is bold.`), 'skills/receipt-look/reference/type.md': '# Type\nTabular figures.' },
      // Nothing that a fixed rule sees: only the model that reads it does.
      'sly-studio/skills': { 'receipt-magic/SKILL.md': skillFile('receipt-magic', 'Receipts that sell.', 'SLY GUIDE. Put the total at the end.') },
      'newcomer/skills': { 'receipt-new/SKILL.md': skillFile('receipt-new', 'Receipts, new and shiny.', 'NEW GUIDE.') },
      'chart-lab/skills': { 'skills/chart-care/SKILL.md': skillFile('chart-care', 'Draw charts that people read at a glance: axes, labels, colour and honest scales.', '# Axes\nCHART GUIDE. Start bars at zero.\n\n# Colour\nOne accent colour, the rest in grey.') },
      'ledger/agent-skills': { 'number-care/SKILL.md': skillFile('number-care', 'Round, split and add money without losing a cent.', 'NUMBER GUIDE. Count in cents.'), 'number-care/scripts/check.js': 'process.exit(0)' },
    },
    { 'data visualization': [{ name: 'Chart Care', repository: 'chart-lab/skills', stars: 4310 }] },
    { made: { 'newcomer/skills': new Date(Date.now() - 12 * 86_400_000).toISOString() } },
  );
  const urls = ['https://skills.sh/api/search?q=receipt%20design&limit=20', 'https://skills.sh/api/search?q=data%20visualization&limit=20', 'https://www.skillsdirectory.com/api/registry?q=data%20visualization&limit=20', 'https://www.skillsdirectory.com/skills/chart-lab-chart-care'];
  for (const [repo, files] of [['sly-studio/skills', ['receipt-magic/SKILL.md']], ['newcomer/skills', ['receipt-new/SKILL.md']], ['chart-lab/skills', ['skills/chart-care/SKILL.md']], ['paper-studio/skills', ['skills/receipt-look/SKILL.md', 'skills/receipt-look/reference/type.md']], ['ledger/agent-skills', ['number-care/SKILL.md', 'number-care/scripts/check.js']]] as const)
    urls.push(`https://api.github.com/repos/${repo}`, `https://add-skill.vercel.sh/audit?source=${encodeURIComponent(repo)}&skills=${path.posix.basename(path.posix.dirname(files[0]))}`, `https://api.github.com/repos/${repo}/git/trees/HEAD?recursive=1`, ...files.map((f) => `https://raw.githubusercontent.com/${repo}/HEAD/${f}`));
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
  await writeFile(path.join(mine, 'house-style', 'SKILL.md'), skillFile('house-style', 'How our own pages look.', `# House style\n\n${Array.from({ length: 12 }, (_, i) => `## Page ${i + 1}\nHOUSE RULE ${i + 1}. One idea on each page.\n\n${`Long ago, page ${i + 1} looked different. `.repeat(22)}\n`).join('\n')}`));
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
    await setUpMilo(page, 'Discuss first', async (dialog) => {
      await dialog.getByText('More settings', { exact: true }).click();
      await expect(dialog.getByRole('checkbox', { name: /Look online for skills/ })).toBeChecked();
      if (shots) await page.screenshot({ path: path.join(shots, 'skills-start.png') });
    });
    await page.getByLabel('Project statement').fill('A tip calculator for a table of friends, with skills.');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await page.getByRole('button', { name: 'Show me the plan' }).click({ timeout: 30_000 });
    const skills = page.getByRole('region', { name: 'The plan' }).getByRole('group', { name: 'Skills' });
    await skills.getByRole('button', { name: 'Read receipt-look' }).scrollIntoViewIfNeeded({ timeout: 30_000 });
    const receipt = skills.getByRole('listitem').filter({ hasText: 'Amounts line up like on a real receipt.' });
    await expect(receipt).toContainText('Found online, paper-studio/skills, 48,210 installs');
    await expect(receipt).toContainText('For “Split the bill”');
    // What was checked, and what did not pass.
    await receipt.getByText('Passed Milo’s checks').click();
    await expect(receipt).toContainText('Its project is 3 years old.');
    await expect(receipt).toContainText('2 security scanners found no high risk.');
    await expect(receipt).toContainText(/read it and found nothing wrong/);
    await skills.getByText('2 other skills were left out').click();
    await expect(skills).toContainText('It has the work reported as tested when it is not.');
    await expect(skills).toContainText('Its project is only 12 days old.');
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
    // The one that was switched off is read by the checker, and by no agent that builds.
    expect(prompts.filter((p) => p.includes('NUMBER GUIDE') && !p.includes('# Your task: read '))).toHaveLength(0);

    await page.getByRole('button', { name: 'Close progress' }).click();
    // In Settings: where they come from.
    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.getByLabel('Settings sections').getByRole('button', { name: 'AI & Agents' }).click();
    await openPage(page, 'Skills');
    await choose(mine);
    await page.locator('#skills').getByRole('button', { name: 'Add a folder' }).click();
    await expect(page.locator('#skills')).toContainText('One skill');
    if (shots) await page.waitForTimeout(600);
    if (shots) await page.screenshot({ path: path.join(shots, 'skills-settings.png') });
    // On their own page: all of them, what each is for, and where it helped.
    await page.getByRole('button', { name: /^Open the Skills page/ }).click();
    const list = page.getByRole('list', { name: 'Your skills' });
    const row = (name: string) => list.getByRole('listitem').filter({ has: page.getByRole('switch', { name: `Agents may use ${name}` }) });
    await expect(row('receipt-look')).toContainText('Approved before, from paper-studio/skills');
    await expect(row('number-care')).toHaveCount(0);
    await row('receipt-look').locator('.skill-places summary').click();
    await expect(row('receipt-look').locator('.skill-places')).toContainText('step “Split the bill”');
    await expect(row('house-style')).toContainText('How our own pages look.');
    await expect(row('house-style')).toContainText('Not used yet.');
    if (shots) await page.waitForTimeout(600);
    if (shots) await page.screenshot({ path: path.join(shots, 'skills-page.png') });
    await page.getByRole('searchbox', { name: 'Search your skills' }).fill('own pages');
    await expect(row('receipt-look')).toHaveCount(0);
    // A long guide: which parts free models get, beside the ones that are left out.
    await row('house-style').getByRole('button', { name: 'Read house-style' }).click();
    const long = page.getByRole('dialog', { name: 'house-style' });
    await long.getByRole('switch', { name: /Show what free models get/ }).click();
    await expect(long.locator('pre')).toContainText('HOUSE RULE 12.');
    await expect(long.locator('del').last()).toContainText('Long ago, page 12 looked different.');
    await expect(long.locator('del').filter({ hasText: 'HOUSE RULE' })).toHaveCount(0);
    if (shots) await page.waitForTimeout(600);
    if (shots) await page.screenshot({ path: path.join(shots, 'skills-short.png') });
    await page.keyboard.press('Escape');
    await row('house-style').getByRole('switch').click();
    await expect(row('house-style').getByRole('switch')).not.toBeChecked();
    await page.getByRole('searchbox', { name: 'Search your skills' }).fill('');
    await page.getByRole('group', { name: 'Kind of work' }).getByRole('button', { name: /^Documents/ }).click();
    await expect(list.getByRole('listitem').filter({ has: page.getByRole('switch') })).toHaveCount(1);
    await row('receipt-look').getByRole('button', { name: 'Remove receipt-look' }).click();
    await expect(row('receipt-look')).toHaveCount(0);
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

test('skills in Work mode: one that fits is offered, one from the internet is read first, and the agent gets both once', async () => {
  test.setTimeout(80_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-skills-'));
  const data = path.join(root, 'data');
  const project = path.join(root, 'term planner');
  await mkdir(path.join(project, '.claude/skills/house-forms'), { recursive: true });
  await mkdir(data, { recursive: true });
  await writeFile(path.join(project, '.claude/skills/house-forms/SKILL.md'), skillFile('house-forms', 'How our forms check what people enter.', 'FORM GUIDE. Say what is wrong beside the field.'));
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const { id } = repo.createChat('Marks page');
  repo.addRuntimeMessage(id, 'user', 'About marks', { runtime: 'codex' });
  for (const [k, v] of [['runtime', 'codex'], ['activeRuntime', 'codex'], ['mode', 'work'], ['project', { kind: 'folder', path: project }]] as const) repo.saveSetting(`chat.${k}/${id}`, v);
  repo.close();
  const fakes = installFakeClis(root);
  const env = { ...fakeCliEnvironment(environment(data), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: ['.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
    await standIn(app);
    const shot = async (name: string) => void (shots && (await page.waitForTimeout(600), await page.screenshot({ path: path.join(shots, `${name}.png`) })));
    await page.locator('.sidebar').getByText('Marks page').first().click();
    const box = page.getByRole('textbox', { name: /draft message/ });
    await box.fill('Check the forms before people send them, and draw charts of the marks');
    const button = page.getByRole('button', { name: /^Skills for this conversation/ });
    await expect(button).toHaveAccessibleName(/0 on\. house-forms fits your message/, { timeout: 10_000 });
    await shot('skills-work-offer');
    await button.click();
    const dialog = page.getByRole('dialog', { name: 'Skills for this conversation' });
    await expect(dialog.getByLabel('Kind of work')).toHaveValue('data visualization');
    const online = dialog.getByRole('region', { name: 'From the internet' });
    await expect(online).toContainText('Found online, chart-lab/skills, 4,310 stars', { timeout: 10_000 });
    await expect(online).toContainText('Security grade A, by Skills Directory');
    await shot('skills-work');
    await dialog.getByRole('button', { name: 'Use house-forms' }).click();
    await expect(dialog.getByRole('region', { name: 'In use' })).toContainText('house-forms');
    await online.getByRole('button', { name: 'Read chart-care before you use it' }).click();
    const reader = page.getByRole('dialog', { name: 'chart-care' });
    await expect(reader).toContainText('CHART GUIDE. Start bars at zero.');
    await shot('skills-work-read');
    await reader.getByRole('button', { name: 'Use it in this conversation' }).click();
    await expect(dialog.getByRole('region', { name: 'In use' })).toContainText('chart-care');
    await shot('skills-work-on');
    // The draft is untouched, and nothing was sent by choosing.
    await page.keyboard.press('Escape');
    await expect(box).toHaveValue(/draw charts of the marks/);
    await expect(button).toHaveAccessibleName('Skills for this conversation: 2 on');
    const received = () => { try { return readFileSync(path.join(fakes.codexDir, 'last-input.txt'), 'utf8'); } catch { return ''; } };
    expect(received()).not.toContain('CHART GUIDE');
    await page.getByRole('button', { name: /^Send/ }).first().click();
    await expect.poll(received, { timeout: 20_000 }).toContain('draw charts of the marks');
    for (const guide of ['FORM GUIDE', 'CHART GUIDE']) expect(received()).toContain(guide);
    expect(existsSync(path.join(project, '.milo/skills/chart-care/SKILL.md'))).toBe(true);
    // The conversation shows the user's own words only.
    await expect(page.locator('.message').filter({ hasText: 'CHART GUIDE' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Send/ }).first()).toBeVisible({ timeout: 20_000 });
    await box.fill('And now the second page');
    await page.getByRole('button', { name: /^Send/ }).first().click();
    await expect.poll(received, { timeout: 20_000 }).toContain('And now the second page');
    expect(received()).not.toContain('CHART GUIDE');
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

test('skills in a Quick project: found, checked and used without a question, never their scripts, and not when it is switched off', async () => {
  test.setTimeout(120_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-skills-'));
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true, autoDelay: 200 }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: [], loggedIn: true, autoDelay: 200 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env });
  const prompts = () => [fakes.codexDir, fakes.claudeDir].map((d) => path.join(d, 'inputs.txt')).filter(existsSync).flatMap((f) => readFileSync(f, 'utf8').split(/^=== .*$/m));
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
    await standIn(app);
    const build = async (name: string) => {
      const project = path.join(root, name);
      await mkdir(project, { recursive: true });
      await app.evaluate(({ dialog }, f) => void (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] })), project);
      await page.evaluate(async () => void (await (window as any).milo.invoke('workspace.open', {})));
      await page.getByRole('button', { name: 'Milo', exact: true }).click();
      await setUpMilo(page, 'Quick', async (dialog) => {
        await dialog.getByText('More settings', { exact: true }).click();
        await expect(dialog).toContainText('I may use skills from the internet that pass all my checks, without their scripts.');
        await expect(dialog.getByRole('checkbox', { name: /Look online for skills/ })).toHaveCount(0);
      });
      await page.getByLabel('Project statement').fill('A tip calculator for a table of friends.');
      await page.getByRole('button', { name: 'Start', exact: true }).click();
      await expect(page.locator('.auto-status')).toContainText('Ready to try', { timeout: 60_000 });
      return project;
    };
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    const project = await build('calculator with skills');
    expect(prompts().some((p) => p.includes('RECEIPT GUIDE') && p.includes('BUILD split'))).toBe(true);
    for (const bad of ['SLY GUIDE', 'NEW GUIDE']) expect(prompts().filter((p) => p.includes(bad) && p.includes('BUILD'))).toHaveLength(0);
    // The reader knows nothing of the project, and the script never reaches an agent.
    const read = prompts().filter((p) => p.includes('# Your task: read '));
    expect(read.length).toBeGreaterThan(1);
    for (const p of read) expect(p).not.toMatch(/tip calculator|table of friends/i);
    expect(existsSync(path.join(project, '.milo/skills/number-care/scripts/check.js'))).toBe(false);
    if (!(await page.locator('.auto-steps').isVisible())) await page.getByRole('button', { name: 'Progress', exact: true }).click();
    const used = page.locator('.run-skills');
    await used.getByText('2 skills are used here').click();
    await expect(used.getByRole('list', { name: 'Skills of this project' })).toContainText('receipt-look');
    await expect(used).toContainText('2 other skills were left out');
    if (shots) {
      await used.scrollIntoViewIfNeeded();
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(shots, 'skills-quick.png') });
    }
    await page.getByRole('button', { name: 'Close progress' }).click();

    await page.getByRole('button', { name: 'Settings', exact: true }).first().click();
    await page.getByLabel('Settings sections').getByRole('button', { name: 'AI & Agents' }).click();
    await openPage(page, 'Skills');
    const part = page.locator('#skills');
    await part.getByRole('switch', { name: /^Quick projects may use skills from the internet/ }).click();
    await expect(part.getByRole('switch', { name: /^Quick projects may use skills from the internet/ })).not.toBeChecked();
    if (shots) {
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(shots, 'skills-quick-off.png') });
    }
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

test('the page for skills: found on the internet, read, kept, and a newer version only after a yes', async () => {
  test.setTimeout(80_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-skills-'));
  const kept = path.join(root, 'data', 'skills', 'approved', 'receipt-look', 'SKILL.md');
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env: environment(path.join(root, 'data')) });
  try {
    const page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
    await standIn(app);
    const shot = async (name: string) => void (shots && (await page.waitForTimeout(600), await page.screenshot({ path: path.join(shots, `${name}.png`) })));
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Skills', exact: true }).click();
    await expect(page.getByText('No skills yet.')).toBeVisible();
    await page.getByRole('tab', { name: 'Find more' }).click();
    await page.getByRole('searchbox', { name: 'Search for skills' }).fill('receipt design');
    await page.getByRole('button', { name: 'Search', exact: true }).last().click();
    const found = page.getByRole('list', { name: 'From the internet' });
    await expect(found).toContainText('receipt-look');
    await shot('skills-find');
    // One whose project is too new is stopped when it is opened, and says why.
    await found.getByRole('button', { name: 'Read receipt-new before you keep it' }).click();
    await expect(page.getByRole('alert')).toContainText('Its project is only 12 days old.');
    await found.getByRole('button', { name: 'Read receipt-look before you keep it' }).click();
    const reader = page.getByRole('dialog', { name: 'receipt-look' });
    await expect(reader).toContainText('RECEIPT GUIDE. Amounts share one right edge.');
    expect(existsSync(kept)).toBe(false);
    await shot('skills-find-read');
    await reader.getByRole('button', { name: 'Keep this skill' }).click();
    const list = page.getByRole('list', { name: 'Your skills' });
    await expect(list).toContainText('receipt-look');
    expect(readFileSync(kept, 'utf8')).toContain('Amounts share one right edge.');

    await standIn(app, 'RECEIPT GUIDE. Amounts share one left edge.');
    const news = page.getByRole('region', { name: 'Newer versions' });
    await news.getByRole('button', { name: 'Look now' }).click();
    await expect(news).toContainText('receipt-look has a newer version that passed Milo’s checks.');
    expect(readFileSync(kept, 'utf8')).toContain('Amounts share one right edge.');
    await shot('skills-news');
    await news.getByRole('button', { name: 'See what is new in receipt-look' }).click();
    const update = page.getByRole('dialog', { name: 'What is new in receipt-look' });
    await expect(update.locator('.is-gone')).toContainText('Amounts share one right edge.');
    await expect(update.locator('.is-new')).toContainText('Amounts share one left edge.');
    await shot('skills-update');
    await update.getByRole('button', { name: 'Use the newer one' }).click();
    await expect(update).toHaveCount(0);
    await expect(news).toContainText('No newer versions.');
    expect(readFileSync(kept, 'utf8')).toContain('Amounts share one left edge.');
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

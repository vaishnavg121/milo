// Opt-in, with MILO_LIVE_SKILLS=1: the real skills.sh, Skills Directory and GitHub, in the real window. Skills are
// downloaded, read and given to a stand-in agent. Nothing of them is run and no plan is used.
import { expect, test, _electron as electron } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { isCode, type ChatSkillsView, type FetchedSkill, type Skill } from '../../src/shared/skills';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { closeMilo, environment } from './helpers';

const shots = process.env.MILO_SHOTS;
const WORDS = (process.env.MILO_LIVE_WORDS || 'threejs,frontend design,excel spreadsheet,accessibility').split(',');

test('real skills are found, downloaded, read and given to an agent, and nothing of them runs', async () => {
  test.skip(!process.env.MILO_LIVE_SKILLS, 'Needs the internet and MILO_LIVE_SKILLS=1');
  test.setTimeout(300_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-skills-real-'));
  const data = path.join(root, 'data');
  const project = path.join(root, 'project');
  await mkdir(project);
  await mkdir(data);
  const repo = new Repository(path.join(data, 'milo.sqlite3'));
  const { id } = repo.createChat('Real skills');
  repo.addRuntimeMessage(id, 'user', 'About skills', { runtime: 'codex' });
  for (const [k, v] of [['runtime', 'codex'], ['activeRuntime', 'codex'], ['mode', 'work'], ['project', { kind: 'folder', path: project }]] as const) repo.saveSetting(`chat.${k}/${id}`, v);
  repo.close();
  const fakes = installFakeClis(root);
  const app = await electron.launch({ args: ['.'], env: { ...fakeCliEnvironment(environment(data), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' } });
  try {
    const page = await app.firstWindow();
    const ask = <T,>(name: string, input: unknown) => page.evaluate(async ([n, i]) => {
      const answer = await (window as unknown as { milo: { invoke: (n: string, i: unknown) => Promise<{ ok: boolean; value?: unknown; error?: string }> } }).milo.invoke(n as string, i);
      if (!answer.ok) throw Error(answer.error);
      return answer.value;
    }, [name, input] as const) as Promise<T>;
    let read = 0;
    const code: string[] = [];
    for (const words of WORDS) {
      const { skills, problem } = await ask<{ skills: Skill[]; problem: string }>('skills.search', { chatId: id, words });
      console.log(`${words}: ${skills.map((s) => `${s.id} (${s.source}, ${s.installs ?? s.stars}, ${s.grade ?? 'no grade'})`).join('; ') || problem}`);
      expect(problem).toBe('');
      expect(skills.length).toBeGreaterThan(1);
      for (const s of skills.slice(0, 4)) {
        const got = await ask<FetchedSkill>('skills.fetch', { chatId: id, id: s.id });
        expect(got.text.text.length).toBeGreaterThan(200);
        expect(got.skill.source).toBe(s.source);
        if (got.skill.code && code.length < 1) code.push(s.id);
        read++;
      }
    }
    console.log(`${read} real skills downloaded and read`);
    expect(read).toBeGreaterThanOrEqual(8);
    // Through the window, like a person: search, read first, use.
    await page.locator('.sidebar').getByText('Real skills').first().click();
    await page.getByRole('button', { name: /^Skills for this conversation/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Skills for this conversation' });
    await dialog.getByLabel('Kind of work').fill(WORDS[0]);
    await dialog.getByRole('button', { name: 'Search' }).click();
    const online = dialog.getByRole('region', { name: 'From the internet' });
    const first = online.getByRole('button', { name: /^Read .* before you use it/ }).first();
    await expect(first).toBeVisible({ timeout: 30_000 });
    if (shots) await page.screenshot({ path: path.join(shots, 'skills-real-list.png') });
    await first.click();
    await expect(page.getByRole('button', { name: 'Use it in this conversation' })).toBeVisible({ timeout: 30_000 });
    if (shots) await page.screenshot({ path: path.join(shots, 'skills-real-read.png') });
    await page.getByRole('button', { name: 'Use it in this conversation' }).click();
    await expect(dialog.getByRole('region', { name: 'In use' }).getByRole('listitem')).toHaveCount(1);
    // One with scripts, which stay out.
    if (code.length) {
      const got = await ask<FetchedSkill>('skills.fetch', { chatId: id, id: code[0] });
      await ask<ChatSkillsView>('skills.use', { chatId: id, id: code[0], hash: got.hash, scripts: false });
    }
    await page.keyboard.press('Escape');
    await page.getByRole('textbox', { name: /draft message/ }).fill('Hello');
    await page.getByRole('button', { name: /^Send/ }).first().click();
    const given = path.join(project, '.milo/skills');
    const wanted = code.length ? 2 : 1;
    await expect.poll(() => (existsSync(given) ? readdirSync(given).length : 0), { timeout: 30_000 }).toBe(wanted);
    await expect.poll(() => { try { return readFileSync(path.join(fakes.codexDir, 'last-input.txt'), 'utf8'); } catch { return ''; } }, { timeout: 20_000 }).toContain('.milo/skills/');
    const all = readdirSync(given, { recursive: true, encoding: 'utf8' });
    expect(all.filter(isCode)).toEqual([]);
    console.log(`given to the agent: ${all.length} files, no script`);
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

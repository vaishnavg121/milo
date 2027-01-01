import { expect, test } from '@playwright/test';
import { mkdir, mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { launch } from './helpers';
import { openPage } from '../support/ui';

const out = 'evidence/local/0100/jev-desktop';
const KEY = 'jev-test-key-not-real-000000000000';

test('Settings → AI & Agents → Jev: key, test connection, Playground and a non-executing Auto Mode preview (STUB network)', async () => {
  test.setTimeout(180000);
  await mkdir(out, { recursive: true });
  const root = await mkdtemp(path.join(tmpdir(), 'milo-jev-'));
  const data = path.join(root, 'data');
  const app = await launch(data);
  const page = await app.firstWindow();
  try {
    // Stand in for TypeSafe in the main process; record what would have been sent.
    await app.evaluate(() => {
      const g = globalThis as any;
      g.__jevCalls = [];
      g.fetch = async (url: string, init: any) => {
        const body = init?.body ? JSON.parse(init.body) : null;
        g.__jevCalls.push({ url, auth: init?.headers?.Authorization, body });
        if (String(url).endsWith('/v1/models')) return new Response(JSON.stringify({ data: [{ id: 'jev-1.14.0' }, { id: 'jev-preview' }] }), { status: 200 });
        const answers: Record<string, unknown> = {};
        for (const [id, q] of Object.entries<any>(body.questions)) {
          if (q.type === 'noul') answers[id] = { type: 'noul', noul: 0.8 };
          else if (q.type === 'choice') {
            const keys = Object.keys(q.criteria);
            answers[id] = { type: 'choice', choice: keys[0], confidence: 0.7, probabilities: Object.fromEntries(keys.map((k, i) => [k, i === 0 ? 1 : 0])) };
          } else {
            const levels = q.criteria.map((_: string, i: number) => String(i));
            answers[id] = { type: 'score', score: 1, confidence: 0.6, legend: Object.fromEntries(levels.map((l: string, i: number) => [l, q.criteria[i]])), probabilities: Object.fromEntries(levels.map((l: string, i: number) => [l, i === 1 ? 1 : 0])) };
          }
        }
        return new Response(JSON.stringify({ model: 'jev-1.14.0', answers, usage: { input_tokens: 500, output_tokens: 10 } }), { status: 200 });
      };
    });
    // Looking for model servers on this computer (Ollama, LM Studio) is not a Jev request, and never carries the key.
    const calls = async () => {
      const all = await app.evaluate(() => (globalThis as any).__jevCalls as { url: string; auth: string; body: any }[]);
      const local = (c: { url: string }) => /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(String(c.url));
      expect(all.filter(local).every((c) => !JSON.stringify(c).includes(KEY))).toBe(true);
      return all.filter((c) => !local(c));
    };

    // Jev is not a coding model: the picker does not list it.
    await page.getByRole('button', { name: 'Choose OpenCode model', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Choose model' })).not.toContainText(/\bJev\b|TypeSafe/);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'AI & Agents', exact: true }).click();
    await openPage(page, 'Jev');
    const jev = page.locator('#jev-management');
    await jev.scrollIntoViewIfNeeded();
    await expect(jev).toContainText('No key saved. Milo works without one.');
    await expect(jev.getByRole('button', { name: 'Run evaluation', exact: true })).toBeDisabled();

    // Save a key (masked field), then test the connection.
    const field = jev.getByLabel('Jev API key');
    await expect(field).toHaveAttribute('type', 'password');
    await field.fill(KEY);
    await jev.getByRole('button', { name: 'Save key', exact: true }).click();
    await expect(jev).toContainText('Key saved for TypeSafe (direct).');
    await expect(field).toHaveValue('');
    await expect(page.locator('body')).not.toContainText(KEY);
    await jev.getByRole('button', { name: 'Test connection', exact: true }).click();
    await expect(jev).toContainText(/Connected: jev-1\.14\.0 answered/);
    await expect(jev).toContainText(/Verified with jev-1\.14\.0/);
    let sent = await calls();
    expect(sent.every((c) => c.url.startsWith('https://api.typesafe.ai/'))).toBe(true);
    expect(sent.every((c) => c.auth === `Bearer ${KEY}`)).toBe(true);

    // Playground: a template, a run, visualized probabilities, history.
    await jev.getByRole('combobox', { name: 'Template' }).selectOption('planning');
    await expect(jev.getByLabel('Jev state')).toHaveValue(/Make the app faster/);
    await jev.getByLabel('Jev state').fill('User objective: "Speed up startup." Token sk-abcdefghijklmnopqrstuvwx1234 is in the logs.');
    await jev.getByRole('button', { name: 'Run evaluation', exact: true }).click();
    const result = jev.getByLabel('Jev result');
    await expect(result).toContainText('needs_plan');
    await expect(result).toContainText('80%');
    sent = await calls();
    expect(JSON.stringify(sent.at(-1)!.body)).not.toContain('sk-abcdefghijklmnopqrstuvwx1234');
    await expect(jev.locator('.jev-history summary')).toContainText('History (2)');
    await page.screenshot({ path: `${out}/playground.png`, fullPage: true });

    // Auto Mode preview: eligibility is deterministic and nothing runs.
    const preview = jev.getByLabel('Auto Mode preview');
    await expect(preview).toContainText('Experimental');
    await preview.getByLabel('Auto Mode task').fill('Fix the failing login test.');
    await preview.getByText('Needs edits or commands (Work mode)').click();
    await preview.getByRole('button', { name: 'Check eligibility', exact: true }).click();
    const list = preview.getByLabel('Eligible agents');
    await expect(list).toContainText(/Cursor not eligible: .*Chat mode only/);
    const before = (await calls()).length;
    await preview.getByRole('button', { name: 'Ask Jev (billed)', exact: true }).click();
    await expect(preview.getByLabel('Jev assessment')).toContainText('category');
    expect((await calls()).length).toBe(before + 1);
    await page.screenshot({ path: `${out}/auto-mode-preview.png`, fullPage: true });

    const lab = jev.getByRole('region', { name: 'Auto Mode Lab', exact: true });
    await lab.getByLabel('Routing method').selectOption('direct');
    const requestCount = (await calls()).length;
    await lab.getByRole('button', { name: 'Run simulation', exact: true }).click();
    expect((await calls()).length).toBe(requestCount);
    await lab.getByText('One live Jev evaluation', { exact: true }).click();
    const evaluate = lab.getByRole('button', { name: 'Evaluate once with Jev', exact: true });
    await expect(evaluate).toBeDisabled();
    await lab.getByLabel('Authorize this single billed evaluation').check();
    await evaluate.click();
    await expect(lab.getByRole('status')).toContainText('Live Jev decision with simulated execution · completed');
    await expect(evaluate).toBeDisabled();
    const labCalls = await calls();
    expect(labCalls).toHaveLength(requestCount + 1);
    expect(JSON.parse(labCalls.at(-1)!.body.state).objective).toBe('What is a leap year?');
    expect(labCalls.at(-1)!.body.questions).toHaveProperty('route');
    expect(JSON.stringify(labCalls.at(-1)!.body)).not.toMatch(/failing login test|Speed up startup/);

    // The key is stored encrypted, not in the database or settings.
    const files = await readdir(data, { recursive: true });
    for (const f of files) {
      const full = path.join(data, String(f));
      const text = await readFile(full).then((b) => b.toString('latin1')).catch(() => '');
      expect(text.includes(KEY), String(f)).toBe(false);
    }

    // Remove the key: back to manual-only, and nothing more is sent.
    await jev.getByRole('button', { name: 'Remove key', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Remove the key', exact: true }).click();
    await expect(jev).toContainText('No key saved. Milo works without one.');
  } finally {
    await app.close();
  }
});

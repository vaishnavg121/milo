// Posts of a routine through Milo's real main process and window: written, signed in to with one's own app, changed, posted
// once, and what happens when no answer comes. The agents, LinkedIn and X are stand-ins: nothing leaves this computer.
import { expect, test, _electron as electron, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { closeMilo, environment } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';

const shots = process.env.MILO_SHOTS;
type Seen = { url: string; body: string };

test('a routine writes posts, and each goes out once, after a yes, with the words as they stand there', async () => {
  test.setTimeout(180_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-posts-'));
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [], autoDelay: 250 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ args: [process.env.MILO_TEST_APP || '.', ...(shots ? ['--force-device-scale-factor=2'] : [])], env });
  const page: Page = await app.firstWindow();
  const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `posts-${name}.png`) })));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await app.evaluate(({ BrowserWindow, shell }) => {
      BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 900 });
      const g = globalThis as any;
      Object.assign(g, { opened: [], sent: [], dead: false });
      const real = g.fetch;
      const say = (body: unknown, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
      g.fetch = async (url: string, init: any = {}) => {
        const at = new URL(String(url));
        if (!/(^|\.)(x|linkedin)\.com$/.test(at.hostname)) return real(url, init);
        g.sent.push({ url: at.origin + at.pathname, body: String(init.body || '') });
        if (/accessToken$/.test(at.pathname)) return say({ access_token: 'made-up', expires_in: 5_184_000 });
        if (/userinfo$/.test(at.pathname)) return say({ sub: '42', name: 'Ann Example' });
        if (/ugcPosts$/.test(at.pathname)) return say({}, 201, { 'x-restli-id': 'urn:li:share:7' });
        if (/oauth2\/token$/.test(at.pathname)) return say({ access_token: 'made-up', refresh_token: 'made-up-too', expires_in: 7200 });
        if (/users\/me$/.test(at.pathname)) return say({ data: { id: '9', username: 'ann' } });
        if (/\/2\/tweets$/.test(at.pathname)) {
          if (g.dead) throw new TypeError('fetch failed');
          return say({ data: { id: '77' } }, 201);
        }
        throw new TypeError(`not expected: ${at.href}`);
      };
      // "The browser": the user allows it, and the service sends them back.
      shell.openExternal = async (url: string) => {
        g.opened.push(url);
        const back = new URL(url).searchParams.get('redirect_uri');
        if (back) void real(`${back.replace('localhost', '127.0.0.1')}?code=made-up&state=${new URL(url).searchParams.get('state')}`).catch(() => {});
      };
    });
    const sent = (part: string) => app.evaluate((_e, p) => ((globalThis as any).sent as Seen[]).filter((s) => s.url.endsWith(p)), part);
    const main = page.locator('.routines-page');
    await page.getByRole('button', { name: 'Routines', exact: true }).click();
    await main.getByLabel('What should Milo do again and again?').fill('My daily posts for LinkedIn and X about what I learn');
    await main.getByRole('combobox', { name: 'Models' }).selectOption('paid');
    await main.getByRole('button', { name: 'Plan it with me' }).click();
    await main.getByRole('button', { name: 'Use your suggestions for the rest' }).click({ timeout: 30_000 });
    const yes = main.getByRole('region', { name: 'Your yes' });
    await expect(yes).toContainText('Milo asks you before each post', { timeout: 30_000 });
    await shot('1-plan');
    await yes.getByRole('button', { name: 'This is right' }).click();

    // A trial only shows what it wrote.
    await main.getByRole('button', { name: 'Trial run' }).click();
    const did = main.getByRole('region', { name: 'What it did' });
    await expect(did.getByRole('listitem').first()).toContainText('Done', { timeout: 60_000 });
    const back = main.getByRole('button', { name: 'All routines' });
    await back.click();
    await expect(main.locator('.post-card')).toHaveCount(0);

    // The user's own app at LinkedIn. Its secret is nowhere to be seen afterwards.
    const where = main.getByRole('region', { name: 'Where Milo may post' });
    await where.getByRole('listitem').filter({ hasText: 'LinkedIn' }).getByRole('button', { name: 'Connect' }).click();
    const dialog = page.getByRole('dialog', { name: 'Connect LinkedIn' });
    await expect(dialog).toContainText('http://localhost:47831/callback');
    await expect(dialog.getByRole('button', { name: 'Sign in in the browser' })).toBeDisabled();
    await dialog.getByLabel('Client ID').fill('made-up-app');
    await dialog.getByLabel('Client secret').fill('made-up-secret');
    await shot('2-connect');
    await dialog.getByRole('button', { name: 'Sign in in the browser' }).click();
    await expect(where).toContainText('Ann Example');
    expect(await page.evaluate(async () => JSON.stringify((await (window as any).milo.invoke('routines.view', undefined)).value))).not.toContain('made-up');

    // A real run: two posts wait, and nothing went out.
    await main.getByRole('button', { name: 'Open My daily posts' }).click();
    await main.getByRole('button', { name: 'Run now' }).click();
    await expect(did.getByRole('listitem')).toHaveCount(2, { timeout: 30_000 });
    await expect(did.getByRole('listitem').first()).toContainText('Done', { timeout: 60_000 });
    if (await back.count()) await back.click();
    const linkedin = main.getByRole('listitem', { name: 'My daily posts: post for LinkedIn' });
    const x = main.getByRole('listitem', { name: 'My daily posts: post for X' });
    await expect(linkedin).toBeVisible();
    await expect(x).toContainText('Milo is not connected to X, so you post it yourself.');
    await shot('3-waiting');
    expect([await sent('/ugcPosts'), await sent('/tweets')]).toEqual([[], []]);

    // Changed, too long, and right again. Two clicks on the button are one post.
    const box = linkedin.getByRole('textbox', { name: 'Post for LinkedIn' });
    await box.fill('a'.repeat(3001));
    await expect(linkedin).toContainText('1 characters too long for LinkedIn');
    await expect(linkedin.getByRole('button', { name: 'Yes, post it' })).toBeDisabled();
    await box.fill('Today I learned what a scheduler does.');
    await linkedin.getByRole('button', { name: 'Yes, post it' }).dblclick();
    await expect(linkedin).toHaveCount(0);
    const out = await sent('/ugcPosts');
    expect(out).toHaveLength(1);
    expect(JSON.parse(out[0].body)).toMatchObject({ author: 'urn:li:person:42', specificContent: { 'com.linkedin.ugc.ShareContent': { shareCommentary: { text: 'Today I learned what a scheduler does.' } } } });

    // X takes money, so without an amount nothing is posted there.
    await where.getByRole('listitem').filter({ hasText: 'Connect' }).last().getByRole('button', { name: 'Connect' }).click();
    const other = page.getByRole('dialog', { name: 'Connect X' });
    await other.getByLabel('Client ID').fill('made-up-app');
    await other.getByRole('button', { name: 'Sign in in the browser' }).click();
    await expect(where).toContainText('@ann');
    await expect(x).toContainText('X takes money for each post, and no amount is set for it.');
    await expect(x.getByRole('button', { name: 'Yes, post it' })).toHaveCount(0);
    await where.getByLabel('X may cost at most, in dollars a month').fill('1');
    await where.getByRole('button', { name: 'Save' }).click();
    await expect(x).toContainText('Costs about $0.015');
    await shot('4-money');

    // No answer from X: Milo asks, and does not send it again.
    await app.evaluate(() => void ((globalThis as any).dead = true));
    await x.getByRole('button', { name: 'Yes, post it' }).click();
    await expect(x).toContainText('Is this post on X?');
    await shot('5-unsure');
    expect(await sent('/tweets')).toHaveLength(1);
    await x.getByRole('button', { name: 'No, it is not' }).click();
    await app.evaluate(() => void ((globalThis as any).dead = false));
    await x.getByRole('button', { name: 'Yes, post it' }).click();
    await expect(main.locator('.post-card')).toHaveCount(0);
    expect(await sent('/tweets')).toHaveLength(2);
    await main.getByRole('button', { name: 'Open My daily posts' }).click();
    await expect(did.getByRole('listitem').first()).toContainText('Posted on LinkedIn');
    await expect(did.getByRole('listitem').first()).toContainText('Posted on X');
    await shot('6-out');
    expect(errors).toEqual([]);
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

// The user's own recording through Milo's real main process and window: chosen, cut where it is quiet, changed by words,
// by settings and by hand, and taken back. FFmpeg really cuts; the agent is a stand-in, and no speech model is here.
import { expect, test, _electron as electron } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { findFfmpeg } from '../../src/main/media/ffmpeg';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { standIn } from '../support/skillSites';
import { closeMilo, environment, miloUnderTest } from './helpers';

const shots = process.env.MILO_SHOTS;

test('a recording of the user is cut after a yes, and the recording itself stays as it was', async () => {
  const program = findFfmpeg();
  test.skip(!program, 'FFmpeg is not on this computer');
  test.setTimeout(240_000);
  const root = await mkdtemp(path.join(tmpdir(), 'milo-cuts-'));
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ loggedIn: true, log: [] }));
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ signedIn: true, log: [], autoDelay: 100 }));
  const talk = path.join(root, 'My talk.mp4');
  execFileSync(program!, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=11', '-f', 'lavfi', '-i', "sine=f=440:d=11,volume='if(between(t,0.5,2.7)+between(t,4.5,6.7)+between(t,8.2,10.4),0.6,0.0005)':eval=frame", '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', talk]);
  const was = readFileSync(talk);
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env });
  const page = await app.firstWindow();
  const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `cut-${name}.png`) })));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await app.evaluate(({ BrowserWindow, dialog }, file) => {
      BrowserWindow.getAllWindows()[0].setBounds({ width: 1360, height: 900 });
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, talk);
    await standIn(app);
    const main = page.locator('.videos-page');
    await page.getByRole('button', { name: 'Videos', exact: true }).click();
    await main.getByRole('button', { name: 'Edit my recording' }).click();
    await expect(main).toContainText('Milo cannot understand words yet');
    await main.getByRole('combobox', { name: 'Models' }).selectOption('paid');
    await expect(main.getByRole('button', { name: 'Choose the recording' })).toBeDisabled();
    await main.getByRole('button', { name: 'Cut the pauses and add captions' }).click();
    await main.getByLabel('What should happen to your recording?').fill('Cut the pauses');
    await shot('1-start');
    await main.getByRole('button', { name: 'Choose the recording' }).click();

    // A clear wish needs no model. Nothing is cut before the yes.
    const yes = main.getByRole('region', { name: 'Your yes' });
    await expect(yes).toContainText('0:11 becomes 0:07', { timeout: 60_000 });
    await expect(main.getByRole('heading', { name: 'My talk' })).toBeVisible();
    const parts = main.getByRole('region', { name: 'What stays' });
    await expect(parts).toContainText('3 of 3 parts');
    const folder = path.join(root, 'data', 'Documents', 'Milo Videos', 'My talk cut');
    expect(readdirSync(folder)).toEqual(['parts']);

    // In the user's words, by hand, and back.
    await main.getByLabel('What should be different?').fill('Only the beginning and the end');
    await main.getByRole('button', { name: 'Change it' }).click();
    await expect(main.getByRole('region', { name: 'What was said' })).toContainText('The middle is gone', { timeout: 60_000 });
    await expect(parts).toContainText('2 of 3 parts');
    await expect(parts).toContainText('not the beginning and not the end');
    await expect(main.getByRole('combobox', { name: 'Pauses' })).toHaveValue('tight');
    await parts.getByRole('button').nth(1).click();
    await expect(parts).toContainText('3 of 3 parts');
    await main.getByRole('button', { name: 'Take back “one part back in”' }).click();
    await expect(parts).toContainText('2 of 3 parts');
    await main.getByRole('combobox', { name: 'Shape' }).selectOption('tall');
    await expect(main.getByRole('combobox', { name: 'In this shape' })).toBeVisible();
    await shot('2-parts');
    await yes.getByRole('button', { name: 'Cut it' }).click();

    const film = main.getByRole('region', { name: 'The result' });
    await expect(film).toBeVisible({ timeout: 90_000 });
    await expect.poll(() => film.locator('video').evaluate((v: HTMLVideoElement) => [Math.round(v.duration), v.videoWidth, v.videoHeight])).toEqual([5, 1080, 1920]);
    await shot('3-film');
    expect(existsSync(path.join(folder, 'My talk.mp4'))).toBe(true);
    // Another version gets a file of its own.
    await main.getByRole('combobox', { name: 'Speed' }).selectOption('1.25');
    await main.getByRole('button', { name: 'Cut it again' }).click();
    await expect(film).toContainText('My talk 2.mp4', { timeout: 90_000 });
    expect(existsSync(path.join(folder, 'My talk.mp4'))).toBe(true);
    expect(readFileSync(talk).equals(was)).toBe(true);

    await main.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.getByRole('button', { name: 'Remove it' }).click();
    await expect(main.getByLabel('What should happen to your recording?')).toBeVisible();
    await expect(main.getByRole('list', { name: 'Your recordings' })).toHaveCount(0);
    expect(existsSync(path.join(folder, 'My talk 2.mp4'))).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  }
});

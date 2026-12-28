// Files of every kind through Milo's real main process and its separate reader. Only the CLIs are stand-ins.
import { expect, test, _electron as electron } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Repository } from '../../src/main/database';
import { closeMilo, environment, miloUnderTest } from './helpers';
import { fakeCliEnvironment, installFakeClis } from '../support/fakeCli';
import { setUpMilo } from '../support/choices';
import { zipFixture } from '../support/zipFixture';

const shots = process.env.MILO_SHOTS;
const fixture = (name: string) => path.resolve('tests/fixtures/files', name);
const names = ['timetable.pdf', 'scan.pdf', 'report.docx', 'report.doc', 'slides.pptx', 'slides.ppt', 'marks.xlsx', 'marks.xls', 'scan.png', 'photo.heic'];

/** A Milo of its own with stand-in agents, a chat with Codex and a folder for a project. */
async function setup() {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-files-'));
  const project = path.join(root, 'planner');
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, 'README.md'), '# Term\n');
  await mkdir(path.join(root, 'data'), { recursive: true });
  const repo = new Repository(path.join(root, 'data', 'milo.sqlite3'));
  const chat = repo.createChat('Files');
  repo.addRuntimeMessage(chat.id, 'assistant', 'Hello.', { runtime: 'codex' });
  repo.saveSetting(`chat.runtime/${chat.id}`, 'codex');
  repo.close();
  const fakes = installFakeClis(root);
  writeFileSync(path.join(fakes.codexDir, 'codex-state.json'), JSON.stringify({ log: [], signedIn: true, autoDelay: 300 }));
  writeFileSync(path.join(fakes.claudeDir, 'claude-state.json'), JSON.stringify({ log: [], loggedIn: true, autoDelay: 300 }));
  const env = { ...fakeCliEnvironment(environment(path.join(root, 'data')), [fakes.codexDir, fakes.claudeDir]), MILO_VERIFY_CLI_EXECUTION: '1' };
  const app = await electron.launch({ ...miloUnderTest(...(shots ? ['--force-device-scale-factor=2'] : [])), env });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ width: 1500, height: 950 }));
  return { root, project, app, page, chat, fakes };
}

test('documents and pictures are read by Milo, shown, and reach the agent; pasting works; agents named with @ get them too', async () => {
  test.setTimeout(120_000);
  const { root, project, app, page, chat, fakes } = await setup();
  try {
    const shot = async (name: string) => void (shots && (await page.screenshot({ path: path.join(shots, `${name}.png`) })));
    const choose = (files: string[]) => app.evaluate(({ dialog }, filePaths) => void (dialog.showOpenDialog = async () => ({ canceled: false, filePaths })), files);
    const attach = async () => {
      await page.getByRole('button', { name: 'Add attachment' }).click();
      await page.getByRole('menuitem', { name: 'Files of any type' }).click();
    };
    await page.getByRole('button', { name: /^Files/ }).first().click();
    const box = page.getByLabel('Codex draft message');
    await expect(box).toBeVisible({ timeout: 20_000 });

    // One that cannot be opened is named; the others are there all the same.
    await choose([...names.map(fixture), path.join(root, 'gone.docx')]);
    await attach();
    const chips = page.locator('.attachment-chip');
    await expect(chips).toHaveCount(names.length, { timeout: 40_000 });
    await expect(page.getByText(/gone\.docx: Milo could not open this file/)).toBeVisible();
    await expect(page.locator('.attachment-reading')).toHaveCount(0);
    await shot('files-attached');
    await chips.filter({ hasText: 'timetable.pdf' }).getByRole('button').first().click();
    const dialog = page.getByRole('dialog', { name: /timetable\.pdf · 14 pages/ });
    await expect(dialog).toContainText('| 1000 | CS F211 | Data Structures and Algorithms for Course 0 |');
    await shot('files-what-agents-read');
    await page.keyboard.press('Escape');

    // A screenshot from the clipboard. Text that comes with a picture of itself stays text.
    const paste = (text: string) => box.evaluate(async (el, [data, words]) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], 'image.png', { type: 'image/png' }));
      if (words) transfer.setData('text/plain', words);
      return el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));
    }, [readFileSync(fixture('scan.png')).toString('base64'), text]);
    expect(await paste('cells of a sheet'), 'pasted as text by the browser').toBe(true);
    expect(await paste('')).toBe(false);
    await expect(chips).toHaveCount(names.length + 1);

    await box.fill('When is my midsem?');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(chips).toHaveCount(0, { timeout: 40_000 });
    const given = () => (existsSync(path.join(fakes.codexDir, 'last-input.txt')) ? readFileSync(path.join(fakes.codexDir, 'last-input.txt'), 'utf8') : '');
    await expect.poll(given, { timeout: 20_000 }).toContain('### timetable.pdf (PDF, 14 pages)');
    const text = given();
    expect(text.length, 'little usage for eleven files').toBeLessThan(16_000);
    for (const words of ['Hello & welcome to the lab.', 'Say hello first', '2: Asha,18,41,59', 'This picture is part of the message, number 1.']) expect(text).toContain(words);
    const copy = /in this file, and you can read it: (.*text\.md)/.exec(text)![1];
    expect(readFileSync(copy, 'utf8')).toContain('Course 299');
    await expect(page.locator('.message-attachments span', { hasText: 'marks.xlsx' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 20_000 });
    await shot('files-sent');

    // A model that sees no pictures gets the words in them, read on this computer.
    const invoke = (op: string, input: unknown) => page.evaluate(async ([o, i]) => {
      const r = await (window as any).milo.invoke(o, i);
      if (!r.ok) throw Error(r.error);
      return r.value;
    }, [op, input] as const);
    const state = await invoke('cliRuntime.state', { chatId: chat.id, runtime: 'codex' });
    await invoke('cliRuntime.configure', { chatId: chat.id, runtime: 'codex', model: state.models[0].id });
    await choose([fixture('photo.heic')]);
    await attach();
    await expect(chips).toHaveCount(1, { timeout: 20_000 });
    await box.fill('Which room?');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect.poll(given, { timeout: 30_000 }).toMatch(/Which room\?[\s\S]*Room F-105/);
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible({ timeout: 20_000 });

    // Agents named with @ in the same message box.
    await choose([project]);
    await page.evaluate(async () => void (await (window as any).milo.invoke('workspace.open', {})));
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await choose([fixture('marks.xlsx')]);
    await attach();
    await expect(chips).toHaveCount(1, { timeout: 20_000 });
    await page.locator('.agent-configuration textarea').first().fill('@Codex TEAMPART marks. @Claude TEAMPART week.');
    await page.locator('.mention-bar').getByRole('button', { name: 'Start 2 agents' }).click();
    await expect(chips).toHaveCount(0, { timeout: 30_000 });
    await expect.poll(() => (existsSync(path.join(fakes.claudeDir, 'last-input.txt')) ? readFileSync(path.join(fakes.claudeDir, 'last-input.txt'), 'utf8') : ''), { timeout: 20_000 }).toContain('2: Asha,18,41,59');
  } finally {
    await closeMilo(app);
    await rm(root, { recursive: true, force: true }).catch(() => {});
  }
});

test('any type of file goes along: a program is looked at and never started, a ZIP whole or in part, and a file with passwords waits for a yes', async () => {
  test.setTimeout(100_000);
  const { root, app, page, fakes } = await setup();
  try {
    const shot = async (name: string) => void (shots && (await page.waitForTimeout(500), await page.screenshot({ path: path.join(shots, `${name}.png`) })));
    const put = async (name: string, data: Buffer | string) => (await writeFile(path.join(root, name), data), path.join(root, name));
    const mine = [
      process.execPath,
      await put('page.html', '<h1>Hello page</h1>'),
      await put('notes.md', '# Notes'),
      await put('.env', 'TOKEN=abc123'),
      await put('pack.zip', zipFixture([{ name: 'in/one.txt', data: Buffer.from('ONE') }, { name: 'in/two.txt', data: Buffer.from('TWO') }])),
      await put('old.rar', Buffer.from('526172211a0701000102', 'hex')),
      await put('empty.xyz', ''),
      await put('odd.zzz', Buffer.from([0, 1, 2, 3])),
    ];
    await app.evaluate(({ dialog }, filePaths) => void (dialog.showOpenDialog = async () => ({ canceled: false, filePaths })), mine);
    await page.getByRole('button', { name: /^Files/ }).first().click();
    const box = page.getByLabel('Codex draft message');
    await expect(box).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Add attachment' }).click();
    await page.getByRole('menuitem', { name: 'Files of any type' }).click();
    const chips = page.locator('.attachment-chip');
    await expect(chips).toHaveCount(mine.length, { timeout: 40_000 });
    await expect(page.locator('.attachment-refused')).toHaveCount(0);
    await expect(chips.filter({ hasText: '.env' })).toContainText('Needs your yes');
    await shot('any-file-chips');
    const open = (name: string) => chips.filter({ hasText: name }).getByRole('button').first().click();
    await open(path.basename(process.execPath));
    await expect(page.getByRole('dialog')).toContainText('did not start it');
    await expect(page.getByRole('dialog')).toContainText('ProductName: Node.js');
    await shot('any-file-program');
    await page.keyboard.press('Escape');

    // Without the yes nothing is sent, and the message stays.
    await box.fill('Look at these');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText(/\.env usually holds passwords or keys/).first()).toBeVisible({ timeout: 10_000 });
    await expect(box).toHaveValue('Look at these');
    await open('.env');
    const ask = page.getByRole('dialog', { name: '.env' });
    await expect(ask).toContainText('goes to the companies that run them');
    await shot('any-file-secret');
    await ask.getByRole('button', { name: 'Let the agent read it' }).click();
    await expect(ask).toHaveCount(0);
    await expect(chips.filter({ hasText: '.env' })).not.toContainText('Needs your yes');

    // A ZIP goes whole, unless the user chooses files in it.
    await open('pack.zip');
    const zip = page.getByRole('dialog', { name: /pack\.zip/ });
    await expect(zip).toContainText('Without a choice, the agent gets the whole ZIP file');
    await shot('any-file-zip');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(chips).toHaveCount(0, { timeout: 40_000 });
    const given = () => (existsSync(path.join(fakes.codexDir, 'last-input.txt')) ? readFileSync(path.join(fakes.codexDir, 'last-input.txt'), 'utf8') : '');
    await expect.poll(given, { timeout: 20_000 }).toContain('Look at these');
    const text = given();
    for (const words of ['program for Windows', 'Hello page', '# Notes', 'TOKEN=abc123', 'In it (2 files): in/one.txt, in/two.txt', '### old.rar (file, Archive)', '(This file is empty.)', '### odd.zzz (file)', 'Do not start, install or unpack it unless the user asks']) expect(text).toContain(words);
    expect(text).not.toMatch(/Read-only copy: \S+\.exe/);
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

test('Milo mode, Discuss first: the lead gets what a document says while the plan is still being made', async () => {
  test.setTimeout(100_000);
  const { root, project, app, page, fakes } = await setup();
  try {
    await app.evaluate(({ dialog }, folder) => void (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })), project);
    await page.getByRole('button', { name: /^Files/ }).first().click();
    await page.evaluate(async () => void (await (window as any).milo.invoke('workspace.open', {})));
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.getByRole('button', { name: 'Milo', exact: true }).click();
    await setUpMilo(page);
    await app.evaluate(({ dialog }, filePaths) => void (dialog.showOpenDialog = async () => ({ canceled: false, filePaths })), ['timetable.pdf', 'scan.pdf', 'marks.xlsx'].map(fixture));
    await page.getByRole('button', { name: 'Add attachment' }).click();
    await page.getByRole('menuitem', { name: 'Files of any type' }).click();
    await expect(page.locator('.attachment-chip')).toHaveCount(3, { timeout: 30_000 });
    await page.getByLabel('Project statement').fill('A timetable planner for my campus.');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(page.locator('.auto-status')).toContainText('Your turn', { timeout: 30_000 });
    const read = (name: string) => readFileSync(path.join(project, 'references', name), 'utf8');
    expect(read('timetable.pdf.md')).toContain('Course 299');
    expect(read('marks.xlsx.md')).toContain('2: Asha,18,41,59');
    expect(read('scan.pdf.md')).toContain('Room F-105');
    expect(existsSync(path.join(project, 'references', 'timetable.pdf'))).toBe(true);
    const prompts = [fakes.codexDir, fakes.claudeDir].map((d) => path.join(d, 'last-input.txt')).filter(existsSync).map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(prompts).toContain('references/timetable.pdf.md');
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

test('dropping works in Chat, Work and Milo mode: a picture without a file, any other file, and text', async () => {
  test.setTimeout(100_000);
  const { root, project, app, page } = await setup();
  try {
    await app.evaluate(({ dialog }, folder) => void (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })), project);
    await page.getByRole('button', { name: /^Files/ }).first().click();
    await page.evaluate(async () => void (await (window as any).milo.invoke('workspace.open', {})));
    const picture = readFileSync(fixture('scan.png')).toString('base64');
    const drop = (selector: string, what: 'files' | 'text') => page.locator(selector).first().evaluate((el, [data, kind]) => {
      const transfer = new DataTransfer();
      if (kind === 'text') transfer.setData('text/plain', 'dragged words');
      else {
        transfer.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'from-a-page.png', { type: 'image/png' }));
        transfer.items.add(new File(['x'], 'setup.exe'));
      }
      return el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    }, [picture, what] as const);
    const chips = page.locator('.attachment-chip');
    for (const [mode, area] of [['Chat', '.cli-runtime-panel'], ['Work', '.cli-runtime-panel'], ['Milo', '.auto-panel']]) {
      await page.getByRole('button', { name: mode, exact: true }).click();
      await expect(page.locator(area).first()).toBeVisible({ timeout: 20_000 });
      if (mode === 'Milo') await setUpMilo(page);
      await drop(area, 'files');
      await expect(chips, mode).toHaveCount(2, { timeout: 20_000 });
      await expect(chips.first()).toContainText('from-a-page.png');
      await expect(chips.last()).toContainText('setup.exe');
      await expect(page.locator('.attachment-refused')).toHaveCount(0);
      await page.getByRole('button', { name: 'Remove setup.exe' }).click();
      // Something without files is no error, and the message box takes text itself.
      await drop(area, 'text');
      expect(await drop(`${area} textarea`, 'text')).toBe(true);
      await page.getByRole('button', { name: 'Remove from-a-page.png' }).click();
      await expect(chips).toHaveCount(0);
      await expect(page.getByText(/could not take|Invalid/)).toHaveCount(0);
    }
  } finally {
    await closeMilo(app).catch(() => {});
    await rm(root, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
});

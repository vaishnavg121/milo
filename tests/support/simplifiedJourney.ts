import { expect, type ElectronApplication } from '@playwright/test';
import { mkdtemp, writeFile, readFile, rm, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { zipFixture } from './zipFixture';
import { chatAction } from './ui';
export async function simplifiedJourney(
  launch: (data: string) => Promise<ElectronApplication>,
  evidence = 'evidence/local/072/ux',
) {
  const root = await mkdtemp(path.join(tmpdir(), 'milo050-ux-')),
    textFile = path.join(root, 'note.md'),
    image = path.join(root, 'image.png'),
    archive = path.join(root, 'bundle.zip');
  await writeFile(textFile, 'selected attachment text');
  await writeFile(
    image,
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    ),
  );
  await writeFile(
    archive,
    zipFixture([{ name: 'selected.txt', data: Buffer.from('safe archive selection') }]),
  );
  let app = await launch(path.join(root, 'data'));
  try {
    let page = await app.firstWindow();
    await mkdir(evidence, { recursive: true });
    await page.screenshot({ path: `${evidence}/home.png` });
    await expect(page.locator('.primary-nav button')).toHaveCount(9); // New chat, Incognito, Projects, Plugins, Routines, Videos, Skills, Second brain, Search
    await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await chatAction(page, 'Local notes');
    const draft = page.getByLabel('Write a local note');
    await draft.fill('A persistent draft');
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await expect(draft).toHaveValue('A persistent draft');
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await page
      .getByRole('navigation', { name: 'Work tools' })
      .getByRole('button', { name: 'Files', exact: true })
      .click();
    await expect(page.getByRole('button', { name: 'Close tools', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Close tools', exact: true }).click();
    await expect(draft).toHaveValue('A persistent draft');
    await page.getByRole('button', { name: 'Chat', exact: true }).click();
    await app.evaluate(
      ({ dialog }, paths) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: paths });
      },
      [textFile, image],
    );
    await page.getByRole('button', { name: 'Add attachment', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Files of any type' }).click();
    await expect(page.locator('.attachment-chip')).toHaveCount(2);
    await page.getByRole('button', { name: 'image.png', exact: false }).first().click();
    await expect(page.getByRole('img', { name: 'image.png', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Close dialog', exact: true }).click();
    await page.getByRole('button', { name: 'Remove image.png', exact: true }).click();
    await expect(page.locator('.attachment-chip')).toHaveCount(1);
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
    }, archive);
    await page.getByRole('button', { name: 'Add attachment', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Files of any type' }).click();
    await page.getByRole('button', { name: 'bundle.zip', exact: false }).first().click();
    const zip = page.getByRole('dialog');
    await zip.getByRole('checkbox').check();
    await zip.getByRole('button', { name: 'Attach only these' }).click();
    await expect(page.locator('.attachment-chip')).toHaveCount(2);
    await page.evaluate(() => {
      const input = document.createElement('input');
      input.type = 'file';
      input.id = 'test-drop-input';
      input.hidden = true;
      document.body.appendChild(input);
    });
    await page.locator('#test-drop-input').setInputFiles(textFile);
    await page.locator('#test-drop-input').evaluate((input: HTMLInputElement) => {
      const data = new DataTransfer();
      data.items.add(input.files![0]);
      document
        .querySelector('.clean-conversation')!
        .dispatchEvent(
          new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }),
        );
    });
    await expect(page.locator('.attachment-chip')).toHaveCount(3);
    await page.getByRole('button', { name: 'Remove note.md', exact: true }).last().click();
    await page.locator('#test-drop-input').setInputFiles(image);
    await page.locator('#test-drop-input').evaluate((input: HTMLInputElement) => {
      const data = new DataTransfer();
      data.items.add(input.files![0]);
      document
        .querySelector('.clean-conversation')!
        .dispatchEvent(
          new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }),
        );
    });
    await expect(page.locator('.attachment-chip')).toHaveCount(3);
    await page.getByRole('button', { name: 'Remove Pasted image.png', exact: true }).click();
    const synthetic = await page.evaluate(async () => {
      const snapshot = await window.milo.invoke('chat.create', {draft:true});
      if (!snapshot.ok) throw Error(snapshot.error);
      const taken = await window.milo.dropAttachments(snapshot.value.id, [
        new File(['fake'], 'win.ini'),
      ]);
      // The untouched draft can be this same conversation.
      if (taken.ok) await window.milo.invoke('attachment.remove', { chatId: snapshot.value.id, id: taken.value[0].id });
      return taken;
    });
    // Its own four bytes, never the file of that name on this computer.
    expect(synthetic.ok && synthetic.value[0].size).toBe(4);
    await page.getByRole('button', { name: 'Save local note', exact: true }).click();
    await expect(page.locator('.message')).toHaveCount(1);
    await expect(page.locator('.message-attachments')).toContainText('note.md');
    await expect(page.locator('.attachment-chip')).toHaveCount(0);
    await page.screenshot({ path: `${evidence}/chat.png` });
    await app.evaluate(
      ({ dialog }, file) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
      },
      path.join(root, 'export.md'),
    );
    await chatAction(page, 'Export conversation');
    await expect
      .poll(() => readFile(path.join(root, 'export.md'), 'utf8'))
      .toContain('A persistent draft');
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await page.screenshot({ path: `${evidence}/work.png` });
    await draft.fill('Keep across restart');
    await expect
      .poll(async () => {
        const r = await page.evaluate(() => window.milo.invoke('snapshot', undefined));
        if (!r.ok) return '';
        const c = await page.evaluate(
          (id) => window.milo.invoke('chat.get', { id }),
          r.value.chats[0].id,
        );
        return c.ok ? c.value.draft : '';
      })
      .toBe('Keep across restart');
    await app.close();
    app = await launch(path.join(root, 'data'));
    page = await app.firstWindow();
    await page.locator('.recent-item').first().click();
    await expect(page.getByLabel('Write a local note')).toHaveValue('Keep across restart');
    await expect(page.locator('.message-attachments')).toContainText('selected.txt');
  } finally {
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
}

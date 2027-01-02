import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import electron from 'electron';
import type { PageLook } from '../../src/main/pageLook';

/** Milo's own look at a page (src/main/pageLook.ts), for a test that runs outside the app: in an Electron of its own. */
export function lookOutside() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'milo-look-'));
  // Each one holds a browser profile of 5 MB; hundreds of them once filled the disk.
  process.once('exit', () => { try { rmSync(dir, { recursive: true, force: true }); } catch {} });
  for (const part of ['pageLook', 'pageCss', 'pageTry', 'pageWalk', 'siteKit'])
    writeFileSync(path.join(dir, `${part}.js`), ts.transpileModule(readFileSync(path.resolve(`src/main/${part}.ts`), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText);
  const main = path.join(dir, 'main.cjs');
  writeFileSync(main, `const exports_ = require('./pageLook.js');\nconst { app } = require('electron');\napp.setPath('userData', ${JSON.stringify(path.join(dir, 'data'))});\napp.on('window-all-closed', () => {});\napp.whenReady().then(() => exports_.lookAtPage(process.env.MILO_LOOK)).then((r) => { require('node:fs').writeFileSync(process.env.MILO_LOOK_RESULT, JSON.stringify(r)); app.exit(0); }, () => app.exit(1));\n`);
  let n = 0;
  return (folder: string) =>
    new Promise<PageLook | null>((resolve) => {
      const result = path.join(dir, `${++n}.json`);
      execFile(electron as unknown as string, [main, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], { env: { ...process.env, MILO_LOOK: folder, MILO_LOOK_RESULT: result }, timeout: 180_000, windowsHide: true }, (error) => {
        if (error) console.log(`Milo could not look at the page: ${error.message.slice(0, 200)}`);
        resolve(error ? null : JSON.parse(readFileSync(result, 'utf8')));
      });
    });
}

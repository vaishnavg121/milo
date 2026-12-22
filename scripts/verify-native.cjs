// node-pty 1.1 ships Windows Node-API binaries; verify them in Electron, never the host Node ABI.
const { spawnSync } = require('node:child_process');
if (process.versions.electron) {
  const { loadNativeModule } = require('node-pty/lib/utils');
  const native = loadNativeModule('conpty');
  const nativeRoot = require('node:path').resolve(
    require('node:path').dirname(require.resolve('node-pty/lib/utils')),
    native.dir,
  );
  if (!require('node:fs').existsSync(require('node:path').join(nativeRoot, 'conpty', 'conpty.dll')))
    throw new Error('The bundled ConPTY DLL is missing. Reinstall node-pty.');
  if (typeof native.module.startProcess !== 'function')
    throw new Error('ConPTY binding is incomplete.');
  console.log(
    JSON.stringify({
      electron: process.versions.electron,
      node: process.versions.node,
      abi: process.versions.modules,
      napi: process.versions.napi,
      platform: process.platform,
      arch: process.arch,
      binding: native.dir + 'conpty.node',
      conptyDll: true,
      verified: true,
    }),
  );
} else {
  let electron;
  try {
    electron = require('electron');
  } catch {
    console.error('Install the Electron runtime first: pnpm exec install-electron --no');
    if (process.argv.includes('--if-present')) process.exit(0);
    process.exit(1);
  }
  const result = spawnSync(electron, [__filename], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    windowsHide: true,
    encoding: 'utf8',
    timeout: 15000,
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) {
    console.error(
      'Native verification failed. Reinstall dependencies; if no matching Node-API prebuild is available, install the Windows C++ build tools and run pnpm native:rebuild.',
    );
    process.exit(1);
  }
}

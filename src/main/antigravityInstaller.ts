import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, unlink, copyFile, constants } from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const powershellLiteral = (value: string) => "'" + value.replaceAll("'", "''") + "'";
import { connectionIssue } from './connectionErrors';
const execute = promisify(execFile);
export const manifestBase = 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app';
export type InstallState = {
  phase:
    | 'idle'
    | 'checking'
    | 'downloading'
    | 'verifying'
    | 'installing'
    | 'complete'
    | 'cancelled'
    | 'error';
  bytes: number;
  version: string;
  error: string;
  sha512: string;
  signature: string;
};
export function officialManifest(value: unknown) {
  const m = value as Record<string, unknown>;
  if (
    !m ||
    typeof m.version !== 'string' ||
    !/^\d+\.\d+\.\d+$/.test(m.version) ||
    typeof m.sha512 !== 'string' ||
    !/^[a-f0-9]{128}$/i.test(m.sha512) ||
    typeof m.url !== 'string'
  )
    throw Error('The official release manifest is unsupported. Use the official setup guide.');
  const u = new URL(m.url);
  if (
    u.protocol !== 'https:' ||
    u.hostname !== 'storage.googleapis.com' ||
    u.username ||
    u.password ||
    u.port ||
    u.search ||
    u.hash ||
    !u.pathname.startsWith('/antigravity-public/antigravity-cli/') ||
    !u.pathname.endsWith('.exe')
  )
    throw Error('The release download is outside the verified official source.');
  return { version: m.version, sha512: m.sha512.toLowerCase(), url: u.href };
}
export class AntigravityInstaller {
  private state: InstallState = {
    phase: 'idle',
    bytes: 0,
    version: '',
    error: '',
    sha512: '',
    signature: '',
  };
  private controller: AbortController | null = null;
  private task: Promise<void> | null = null;
  constructor(
    private staging: string,
    private target: string,
    private request: typeof fetch = fetch,
    private run = execute,
  ) {}
  snapshot() {
    return { ...this.state };
  }
  cancel() {
    if (!this.controller || !this.canCancel) return false;
    this.controller.abort();
    return true;
  }
  get running() {
    return this.task !== null;
  }
  get canCancel() {
    return (
      ['checking', 'downloading', 'verifying'].includes(this.state.phase) &&
      !this.controller?.signal.aborted
    );
  }
  async settled() {
    await this.task;
    return this.snapshot();
  }
  start() {
    if (this.task) return this.snapshot();
    this.controller = new AbortController();
    this.state = { phase: 'checking', bytes: 0, version: '', error: '', sha512: '', signature: '' };
    this.task = this.install(this.controller).finally(() => {
      this.task = null;
    });
    return this.snapshot();
  }
  private async install(controller: AbortController) {
    const file = path.join(this.staging, randomUUID() + '.exe');
    let placed = false;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(180000)]);
    try {
      if (!['x64', 'arm64'].includes(process.arch))
        throw Error('This processor is not supported by the official Windows CLI installer.');
      const response = await this.request(
        `${manifestBase}/manifests/windows_${process.arch === 'arm64' ? 'arm64' : 'amd64'}.json`,
        { signal, redirect: 'error' },
      );
      if (!response.ok) throw Error('The official release manifest could not be downloaded.');
      if (!response.body) throw Error('The official release manifest is empty.');
      let manifestText = '';
      for await (const chunk of response.body as any as AsyncIterable<Uint8Array>) {
        manifestText += Buffer.from(chunk).toString('utf8');
        if (Buffer.byteLength(manifestText) > 32768)
          throw Error('The release manifest exceeded its size limit.');
      }
      const m = officialManifest(JSON.parse(manifestText));
      this.state.version = m.version;
      const binary = await this.request(m.url, { signal, redirect: 'error' });
      if (!binary.ok || !binary.body) throw Error('The official CLI download failed.');
      await mkdir(this.staging, { recursive: true });
      const handle = await open(file, 'wx');
      const hash = createHash('sha512');
      this.state.phase = 'downloading';
      try {
        for await (const chunk of binary.body as any as AsyncIterable<Uint8Array>) {
          signal.throwIfAborted();
          this.state.bytes += chunk.length;
          if (this.state.bytes > 512 * 1024 * 1024)
            throw Error('The official binary exceeded the download limit.');
          hash.update(chunk);
          await handle.writeFile(chunk);
        }
      } finally {
        await handle.close();
      }
      this.state.phase = 'verifying';
      this.state.sha512 = hash.digest('hex');
      if (this.state.sha512 !== m.sha512)
        throw Error('The published SHA-512 did not match. Nothing was installed or executed.');
      const signatureEnvironment = { ...process.env };
      delete signatureEnvironment.PSModulePath;
      const signature = await this.run(
        path.join(
          process.env.SystemRoot || 'C:\\Windows',
          'System32',
          'WindowsPowerShell',
          'v1.0',
          'powershell.exe',
        ),
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `$ErrorActionPreference='Stop'; Import-Module (Join-Path $PSHOME 'Modules\\Microsoft.PowerShell.Security\\Microsoft.PowerShell.Security.psd1') -ErrorAction Stop; $s=Get-AuthenticodeSignature -LiteralPath ${powershellLiteral(file)}; [pscustomobject]@{status=[string]$s.Status;subject=[string]$s.SignerCertificate.Subject} | ConvertTo-Json -Compress`,
        ],
        {
          windowsHide: true,
          shell: false,
          timeout: 15000,
          maxBuffer: 16384,
          env: signatureEnvironment,
          signal,
        },
      );
      const signed = JSON.parse(signature.stdout);
      this.state.signature = String(signed.status);
      if (
        signed.status !== 'NotSigned' &&
        (signed.status !== 'Valid' || !/Google (?:LLC|Inc)/i.test(signed.subject))
      )
        throw Error('The executable signature is invalid or does not identify Google.');
      signal.throwIfAborted();
      const checked = await this.run(file, ['--version'], {
        windowsHide: true,
        shell: false,
        timeout: 10000,
        maxBuffer: 65536,
        env: { ...process.env, AGY_CLI_DISABLE_AUTO_UPDATE: 'true' },
        signal,
      });
      const version = `${checked.stdout}\n${checked.stderr}`.match(
        /\b\d+\.\d+\.\d+(?:[-+][\w.-]+)?\b/,
      )?.[0];
      if (version !== m.version)
        throw Error('The downloaded CLI version did not match the release manifest.');
      signal.throwIfAborted();
      this.state.phase = 'installing';
      await mkdir(path.dirname(this.target), { recursive: true });
      // Existing installations are never overwritten by this missing-CLI workflow.
      await copyFile(file, this.target, constants.COPYFILE_EXCL);
      placed = true;
      this.state.phase = 'complete';
    } catch (error) {
      this.state.phase = controller.signal.aborted ? 'cancelled' : 'error';
      const code = (error as NodeJS.ErrnoException).code;
      this.state.error =
        this.state.phase === 'cancelled'
          ? ''
          : signal.aborted
            ? 'The official download timed out. Check your connection and retry.'
            : code === 'EEXIST'
              ? 'An installation already exists. Recheck discovery before retrying.'
              : code === 'ENOSPC'
                ? 'Windows ran out of disk space. Free space and retry.'
                : code === 'EACCES' || code === 'EPERM'
                  ? 'Windows denied access to the install folder. Check its permissions and retry.'
                  : connectionIssue(error).message;
      if (placed) this.state.error += ' The downloaded binary is installed; refresh discovery.';
    } finally {
      await unlink(file).catch(() => {});
      this.controller = null;
    }
  }
}

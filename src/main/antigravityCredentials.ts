import { safeStorage } from 'electron';
import { createServer, type Server } from 'node:net';
import { randomUUID, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { LEGACY_CONNECTION } from '../shared/connections';
import { redactConnectionText } from './connectionErrors';
import { decryptWindowsSecret, encryptWindowsSecret, isWindowsSecret } from './windowsSecrets';

export function powershellLiteral(value: string) {
  return `'${value.replaceAll("'", "''")}'`;
}
// The password is entered through PowerShell's secure prompt. Only an authenticated,
// one-use local pipe carries it to main. Stored keys are never returned to the renderer.
// Typed input still passes through the trusted xterm renderer and terminal IPC.
export class AntigravityCredentials {
  private saving: Promise<void> | null = null;
  private keys = new Map<string, string>();
  private loadFailures = new Set<string>();
  private storageAvailable = false;
  private activeProfile = LEGACY_CONNECTION;
  private server: Server | null = null;
  private timer: NodeJS.Timeout | null = null;
  private phase: 'idle' | 'waiting' | 'saved' | 'error' = 'idle';
  constructor(
    private directory: string,
    private onSaved?: (id: string) => void,
  ) {}
  private file(id: string) {
    if (id !== LEGACY_CONNECTION && !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))
      throw Error('Invalid credential reference.');
    return path.join(this.directory, id === LEGACY_CONNECTION ? 'gemini-key.bin' : id + '.bin');
  }
  async load() {
    this.storageAvailable = process.platform === 'win32';
    if (!this.storageAvailable) return;
    const names = await readdir(this.directory).catch(() => []);
    for (const name of names) {
      const id = name === 'gemini-key.bin' ? LEGACY_CONNECTION : name.replace(/\.bin$/, '');
      if (name !== 'gemini-key.bin' && !/^[a-f0-9-]{36}\.bin$/i.test(name)) continue;
      try {
        const bytes = await readFile(this.file(id));
        if (isWindowsSecret(bytes)) this.keys.set(id, await decryptWindowsSecret(bytes));
        else {
          if (!(await safeStorage.isAsyncEncryptionAvailable()))
            throw Error('Legacy storage unavailable.');
          this.keys.set(id, (await safeStorage.decryptStringAsync(bytes)).result);
        }
      } catch {
        this.loadFailures.add(id);
      }
    }
  }
  environment(id = LEGACY_CONNECTION) {
    const env: NodeJS.ProcessEnv = { ...process.env, AGY_CLI_DISABLE_AUTO_UPDATE: 'true' };
    delete env.GEMINI_API_KEY;
    delete env.GOOGLE_API_KEY;
    delete env.AGY_ADC_AUTH;
    delete env.GOOGLE_GENAI_USE_VERTEXAI;
    const key =
      this.keys.get(id) ||
      (id === LEGACY_CONNECTION && !this.loadFailures.has(id) ? process.env.GEMINI_API_KEY : '');
    if (key) env.GEMINI_API_KEY = key;
    return env;
  }
  state(id = LEGACY_CONNECTION) {
    return {
      phase:
        this.loadFailures.has(id) && this.phase !== 'waiting'
          ? ('error' as const)
          : this.activeProfile === id
            ? this.phase
            : ('idle' as const),
      storageError: this.loadFailures.has(id),
      keyPresent: Boolean(
        this.keys.get(id) ||
        (id === LEGACY_CONNECTION &&
          !this.loadFailures.has(id) &&
          process.env.GEMINI_API_KEY?.trim()),
      ),
      encryptedStorageAvailable: this.storageAvailable,
    };
  }
  redact(value: string) {
    let result = value;
    for (const key of [...this.keys.values(), process.env.GEMINI_API_KEY || ''])
      if (key) result = result.split(key).join('[redacted]');
    return redactConnectionText(result);
  }
  async remove(id: string) {
    if (this.server && this.activeProfile === id) this.cancel();
    await this.saving?.catch(() => {});
    await unlink(this.file(id)).catch((e) => {
      if (e.code !== 'ENOENT') throw e;
    });
    this.keys.delete(id);
    this.loadFailures.delete(id);
  }
  async saveKey(profileId: string, input: string) {
    if (!this.storageAvailable) throw Error('Windows credential storage is unavailable.');
    if (this.server || this.saving) throw Error('Finish the current key setup first.');
    const key = input.trim();
    if (!key || key.length > 4096 || /[\r\n\0]/.test(key)) throw Error('Enter a valid API key.');
    const previous = this.environment(profileId).GEMINI_API_KEY;
    this.activeProfile = profileId;
    this.phase = 'waiting';
    this.saving = this.persist(profileId, key, previous);
    try {
      await this.saving;
      this.phase = 'saved';
    } catch {
      this.phase = 'error';
      throw Error('The key could not be saved. Try again.');
    } finally {
      this.saving = null;
    }
  }
  private async persist(profileId: string, key: string, previous?: string) {
    const file = this.file(profileId);
    const temporary = file + '.' + randomUUID() + '.new';
    try {
      await mkdir(this.directory, { recursive: true });
      const encrypted = await encryptWindowsSecret(key);
      if (this.phase !== 'waiting') throw Error('Setup cancelled.');
      await writeFile(temporary, encrypted, { mode: 0o600, flag: 'wx' });
      if (this.phase !== 'waiting') throw Error('Setup cancelled.');
      await rename(temporary, file);
      this.keys.set(profileId, key);
      this.loadFailures.delete(profileId);
      if (previous !== key) this.onSaved?.(profileId);
    } finally {
      await unlink(temporary).catch(() => {});
    }
  }
  async prompt(profileId = LEGACY_CONNECTION): Promise<string> {
    this.storageAvailable = process.platform === 'win32';
    if (!this.storageAvailable)
      throw Error(
        'Windows encrypted credential storage is unavailable. Use an approved CLI environment instead.',
      );
    if (this.server || this.saving)
      throw Error('Finish the API-key prompt already open in the setup terminal.');
    this.file(profileId);
    this.activeProfile = profileId;
    const pipe = `milo-gemini-${randomUUID()}`,
      token = randomBytes(32).toString('hex');
    this.phase = 'waiting';
    this.server = createServer((socket) => {
      let data = '';
      socket.setTimeout(10000, () => socket.destroy());
      socket.on('error', () => {});
      socket.on('data', async (chunk) => {
        data += chunk.toString('utf8');
        if (Buffer.byteLength(data) > 8192) {
          socket.destroy();
          return;
        }
        if (!data.includes('\n')) return;
        socket.pause();
        let authenticated = false;
        try {
          const value = JSON.parse(data.slice(0, data.indexOf('\n')));
          const received = Buffer.from(typeof value.token === 'string' ? value.token : '');
          const expected = Buffer.from(token);
          if (received.length !== expected.length || !timingSafeEqual(received, expected))
            throw Error();
          if (this.phase !== 'waiting') throw Error();
          authenticated = true;
          if (
            typeof value.key !== 'string' ||
            !value.key.trim() ||
            value.key.length > 4096 ||
            /[\r\n\0]/.test(value.key)
          ) {
            this.phase = 'error';
            this.close();
            throw Error();
          }
          this.saving = this.persist(
            profileId,
            value.key.trim(),
            this.environment(profileId).GEMINI_API_KEY,
          );
          try {
            await this.saving;
          } finally {
            this.saving = null;
          }
          this.phase = 'saved';
          socket.end('OK\n');
          data = '';
          this.close();
        } catch {
          if (authenticated) {
            this.phase = 'error';
            this.close();
          }
          data = '';
          socket.end('ERROR\n');
        }
      });
    });
    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(`\\\\.\\pipe\\${pipe}`, resolve);
    });
    this.timer = setTimeout(() => {
      this.phase = 'error';
      this.close();
    }, 180000);
    this.timer.unref();
    return `$miloSecret = Read-Host 'Approved Gemini API key (hidden)' -AsSecureString; $miloPointer = [IntPtr]::Zero; $miloPipe = $null; try { $miloPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($miloSecret); $miloPipe = [IO.Pipes.NamedPipeClientStream]::new('.', ${powershellLiteral(pipe)}, [IO.Pipes.PipeDirection]::InOut); $miloPipe.Connect(10000); $miloWriter = [IO.StreamWriter]::new($miloPipe, [Text.UTF8Encoding]::new($false), 1024, $true); $miloWriter.AutoFlush = $true; $miloWriter.WriteLine((@{token=${powershellLiteral(token)};key=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($miloPointer)} | ConvertTo-Json -Compress)); $miloReader = [IO.StreamReader]::new($miloPipe); if ($miloReader.ReadLine() -eq 'OK') { $env:GEMINI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($miloPointer); Write-Host 'API key saved with Windows encryption. The native CLI environment is ready. Return to Milo and refresh.' } else { Write-Host 'API key was not saved. Return to Milo and try again.' } } catch { Write-Host 'Secure setup did not complete. Return to Milo and try again.' } finally { if ($miloPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($miloPointer) }; if ($miloPipe) { $miloPipe.Dispose() }; if ($miloSecret) { $miloSecret.Dispose() }; Remove-Variable miloSecret,miloPointer,miloPipe,miloWriter,miloReader -ErrorAction SilentlyContinue }\r`;
  }
  close() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.server?.close();
    this.server = null;
  }
  cancel() {
    if (this.phase === 'waiting') this.phase = 'idle';
    this.close();
    return true;
  }
}

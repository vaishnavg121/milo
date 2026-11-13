import { safeStorage } from 'electron';
import { createServer, type Server } from 'node:net';
import { randomUUID, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';

export function powershellLiteral(value: string) { return `'${value.replaceAll("'", "''")}'`; }
// The password is entered through PowerShell's secure prompt. Only an authenticated,
// one-use local pipe carries it to main; neither the renderer nor a command argument gets it.
export class AntigravityCredentials {
  private key = '';
  private server: Server | null = null;
  private timer: NodeJS.Timeout | null = null;
  private phase: 'idle' | 'waiting' | 'saved' | 'error' = 'idle';
  constructor(private directory: string) {}
  async load() {
    try {
      if (safeStorage.isEncryptionAvailable()) this.key = safeStorage.decryptString(await readFile(path.join(this.directory, 'gemini-key.bin')));
    } catch { /* Missing or undecryptable storage never replaces an inherited CLI key. */ }
  }
  environment() { return { ...process.env, AGY_CLI_DISABLE_AUTO_UPDATE: 'true', ...(this.key ? { GEMINI_API_KEY: this.key } : {}) }; }
  state() { return { phase: this.phase, keyPresent: Boolean(this.key || process.env.GEMINI_API_KEY?.trim()), encryptedStorageAvailable: safeStorage.isEncryptionAvailable() }; }
  async prompt(): Promise<string> {
    if (!safeStorage.isEncryptionAvailable()) throw Error('Windows encrypted credential storage is unavailable. Use an approved CLI environment instead.');
    if (this.server) throw Error('Finish the API-key prompt already open in the setup terminal.');
    const pipe = `milo-gemini-${randomUUID()}`, token = randomBytes(32).toString('hex');
    this.phase = 'waiting';
    this.server = createServer(socket => {
      let data = '';
      socket.setTimeout(10000, () => socket.destroy());
      socket.on('error', () => {});
      socket.on('data', async chunk => {
        data += chunk.toString('utf8');
        if (Buffer.byteLength(data) > 8192) { socket.destroy(); return; }
        if (!data.includes('\n')) return;
        socket.pause();
        let authenticated = false;
        try {
          const value = JSON.parse(data.slice(0, data.indexOf('\n')));
          const received = Buffer.from(typeof value.token === 'string' ? value.token : '');
          const expected = Buffer.from(token);
          if (received.length !== expected.length || !timingSafeEqual(received, expected)) throw Error();
          if (this.phase !== 'waiting') throw Error();
          authenticated = true;
          if (typeof value.key !== 'string' || !value.key.trim() || value.key.length > 4096 || /[\r\n\0]/.test(value.key)) {
            this.phase='error';this.close();throw Error();
          }
          await mkdir(this.directory, { recursive: true });
          const file = path.join(this.directory, 'gemini-key.bin'), temporary = file + '.new';
          await writeFile(temporary, safeStorage.encryptString(value.key.trim()), { mode: 0o600 });
          await rename(temporary, file);
          this.key = value.key.trim();
          this.phase = 'saved';
          socket.end('OK\n');
          data = '';
          this.close();
        } catch {
          if(authenticated) { this.phase='error';this.close(); }
          data = '';
          socket.end('ERROR\n');
        }
      });
    });
    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(`\\\\.\\pipe\\${pipe}`, resolve);
    });
    this.timer = setTimeout(() => { this.phase = 'error'; this.close(); }, 180000);
    this.timer.unref();
    return `$miloSecret = Read-Host 'Approved Gemini API key (hidden)' -AsSecureString; $miloPointer = [IntPtr]::Zero; $miloPipe = $null; try { $miloPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($miloSecret); $miloPipe = [IO.Pipes.NamedPipeClientStream]::new('.', ${powershellLiteral(pipe)}, [IO.Pipes.PipeDirection]::InOut); $miloPipe.Connect(10000); $miloWriter = [IO.StreamWriter]::new($miloPipe, [Text.UTF8Encoding]::new($false), 1024, $true); $miloWriter.AutoFlush = $true; $miloWriter.WriteLine((@{token=${powershellLiteral(token)};key=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($miloPointer)} | ConvertTo-Json -Compress)); $miloReader = [IO.StreamReader]::new($miloPipe); if ($miloReader.ReadLine() -eq 'OK') { $env:GEMINI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($miloPointer); Write-Host 'API key saved with Windows encryption. The native CLI environment is ready. Return to Milo and refresh.' } else { Write-Host 'API key was not saved. Return to Milo and try again.' } } catch { Write-Host 'Secure setup did not complete. Return to Milo and try again.' } finally { if ($miloPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($miloPointer) }; if ($miloPipe) { $miloPipe.Dispose() }; if ($miloSecret) { $miloSecret.Dispose() }; Remove-Variable miloSecret,miloPointer,miloPipe,miloWriter,miloReader -ErrorAction SilentlyContinue }\r`;
  }
  close() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.server?.close();
    this.server = null;
  }
  cancel() { if(this.phase==='waiting')this.phase='idle';this.close();return true; }
}

import {execFile} from 'node:child_process';
import { mkdtemp, rmdir } from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import {geminiMetadataSettings} from './antigravityProfile';
import { powershellLiteral } from './antigravityCredentials';
const execute=promisify(execFile);

// Start the native app in its own Windows console. Milo only observes the
// launch result. The CLI owns input, output, browser flow and account storage.
export async function openAntigravityConsole(executable: string, temp: string) {
  if (process.platform !== 'win32') throw Error('Open the Antigravity CLI from your system terminal.');
  const cwd = await mkdtemp(path.join(temp, 'Milo-Antigravity-Setup-'));
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(?:MILO_.*|JEV.*|ELECTRON_RUN_AS_NODE|GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_GEMINI_BASE_URL|AGY_ADC_AUTH|GOOGLE_APPLICATION_CREDENTIALS|OPENCODE_(?:SERVER_)?PASSWORD)$/i.test(key))
      delete env[key];
  }
  const shell = path.join(env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = `Start-Process -FilePath ${powershellLiteral(executable)} -WorkingDirectory ${powershellLiteral(cwd)} -WindowStyle Normal -ErrorAction Stop`;
  try {
    await execute(shell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], {
      cwd, env, shell: false, windowsHide: true, timeout: 10000, maxBuffer: 16384,
    });
  } catch {
    await rmdir(cwd).catch(() => {});
    throw Error('Windows could not open the Antigravity CLI.');
  }
}
export async function terminalModel(file:string,cwd:string,environment:NodeJS.ProcessEnv,model:string,effort?:string):Promise<string|null>{
  try{
    const result=await execute(file,['--settings',JSON.stringify(geminiMetadataSettings),'models'],{cwd,env:{...environment,AGY_CLI_DISABLE_AUTO_UPDATE:'true'},shell:false,windowsHide:true,timeout:10000,maxBuffer:256*1024});
    const ids=result.stdout.split(/\r?\n/).filter(line=>line.includes('\t')).map(line=>line.split('\t')[0]);
    if(ids.includes(model))return model;
    const combination=effort?`${model}-${effort}`:null;
    return combination&&ids.includes(combination)?combination:null;
  }catch{return null;}
}

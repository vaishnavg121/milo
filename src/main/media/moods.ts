import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { constants, setPriority, tmpdir } from 'node:os';
import path from 'node:path';
import type { VoiceModel } from '../voice/model';
import { fromWav } from './aura';
import { SPEECH_ENGINE } from './models';
import { unpacked } from './program';
import type { Spoken } from './speech';
import { sayNumbers } from './words';

export type Actor = 'man' | 'woman';
const NAMES: Record<Actor, string> = { man: 'ryan', woman: 'serena' };
const LIMIT_MS = 4 * 60_000;
/** A calm way to speak, for words that came without directions. */
export const PLAIN = 'Natural and friendly, like telling a friend. Medium pitch, relaxed speed, short pauses between sentences.';

/** The fast card is not always the first one: the one built into the processor may come before it. */
export const fastCard = (said: string) => /^(\S+)\s+gpu\s/m.exec(said)?.[1] || 'auto';
export const actArgs = (model: string, out: string, device: string, who: Actor, text: string, mood: string, seed: number) =>
  ['tts', model, '-o', out, '--device', device, '--voice', NAMES[who], '--language', 'en', '--seed', String(seed), '--max-seconds', String(Math.min(90, Math.ceil(text.split(/\s+/).length / 1.3) + 8)), '--instructions', mood.trim() || PLAIN, '--', text];

/** A voice that can act: it gets directions besides the words. Qwen3-TTS on the graphics card, run by speech.cpp. */
export class Moods {
  private last: Promise<unknown> = Promise.resolve();
  private stop = new AbortController();
  private device: string | null = null;
  constructor(readonly model: VoiceModel, private test?: (text: string, mood: string) => Spoken) {}

  say(text: string, who: Actor, mood: string, signal: AbortSignal, seed = 11): Promise<Spoken> {
    const stop = AbortSignal.any([signal, this.stop.signal]);
    // One after another: each time the model takes its place on the card.
    const next = this.last.catch(() => {}).then(async () => {
      stop.throwIfAborted();
      if (!this.model.ready) throw Error('The voice with moods is not on this computer.');
      if (this.test) return this.test(text, mood);
      const program = await unpacked(this.model.folder, SPEECH_ENGINE.name, 'speech.exe');
      this.device ??= fastCard(await this.run(program, ['devices'], stop));
      const folder = path.join(tmpdir(), `milo-media-${randomUUID()}`);
      await mkdir(folder);
      try {
        const out = path.join(folder, 'said.wav');
        await this.run(program, actArgs(path.join(this.model.folder, 'model.gguf'), out, this.device, who, sayNumbers(text).replace(/\s+/g, ' ').trim(), mood, seed), stop);
        return fromWav(await readFile(out), 'The voice');
      } finally {
        await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
      }
    });
    this.last = next;
    return next;
  }
  private run(program: string, args: string[], signal: AbortSignal) {
    return new Promise<string>((resolve, reject) => {
      const env = Object.fromEntries(['SystemRoot', 'TEMP', 'TMP', 'PATH', 'LOCALAPPDATA', 'ProgramData'].flatMap((k) => (process.env[k] ? [[k, process.env[k]!]] : [])));
      const child = spawn(program, args, { cwd: path.dirname(program), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], signal: AbortSignal.any([signal, AbortSignal.timeout(LIMIT_MS)]), env });
      if (child.pid)
        try {
          setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
        } catch {}
      let said = '';
      const hear = (d: Buffer) => (said = (said + d).slice(-20_000));
      child.stdout.on('data', hear);
      child.stderr.on('data', hear);
      child.once('error', (e) => reject(e.name === 'AbortError' ? Error(signal.aborted ? 'It was stopped.' : 'The voice took too long, so Milo stopped it. Use a shorter text.') : Error('The program for the voice with moods could not be started.')));
      child.once('close', (code) => {
        if (code === 0) return resolve(said);
        console.warn('Milo voice with moods:', said.slice(-600));
        reject(Error(/out of (device )?memory|failed to allocate|OutOfDeviceMemory|not enough (video )?memory/i.test(said) ? 'The graphics card has not enough free memory for this voice now. Other programs, such as a game, may be using it.' : code === 3 ? 'The voice did not come to an end with this text. Say it in other words.' : 'The voice with moods did not work. Try again.'));
      });
    });
  }
  close() {
    this.stop.abort();
    this.stop = new AbortController();
  }
  async remove() {
    this.close();
    await this.last.catch(() => {});
    await this.model.remove();
  }
}

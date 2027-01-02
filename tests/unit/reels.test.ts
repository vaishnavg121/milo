// Public reels: only links of reels, no account and no detours, slowly, and a rest when Instagram says no.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { findFfmpeg } from '../../src/main/media/ffmpeg';
import { Material } from '../../src/main/media/material';
import { Reels, reelArgs, reelCode, toldReel, why, type Reel } from '../../src/main/media/reels';

const never = () => new AbortController().signal;
const there = { ready: true, folder: '' } as never;

test('only the name of a reel is taken from a link', () => {
  for (const link of ['https://www.instagram.com/reel/DNkpzuaRy-5/', 'instagram.com/reels/DNkpzuaRy-5', 'https://instagram.com/some.one/reel/DNkpzuaRy-5/?igsh=abc', 'https://www.instagram.com/p/DNkpzuaRy-5/']) assert.equal(reelCode(link), 'DNkpzuaRy-5', link);
  for (const link of ['https://evil.example/instagram.com/reel/DNkpzuaRy-5/', 'https://www.instagram.com/someone/', '--exec calc', 'https://instagram.com.evil.example/reel/DNkpzuaRy-5/', 'https://www.instagram.com/reel/DNkpzuaRy-5" --exec', 'DNkpzuaRy-5']) assert.equal(reelCode(link), null, link);
});
test('the program gets no account, no cookies and no detour', () => {
  const args = reelArgs('DNkpzuaRy-5', 'C:\\ffmpeg.exe');
  assert.ok(args.includes('--ignore-config'));
  assert.ok(!args.some((a) => /cookie|proxy|username|password|netrc|impersonate/i.test(a)));
  assert.deepEqual(args.slice(-2), ['--', 'https://www.instagram.com/reel/DNkpzuaRy-5/']);
  assert.equal(why('HTTP Error 429: Too Many Requests').refused, true);
  assert.equal(why('ERROR: [Instagram] x: There is no video in this post').refused, false);
});

test('a reel is read and deleted, one after the other, and a second refusal in a row means an hour of rest', { skip: !findFfmpeg() }, async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'milo-reels-'));
  try {
    const ffmpeg = findFfmpeg()!, film = path.join(root, 'film.mp4'), log = path.join(root, 'log.txt');
    execFileSync(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=180x320:d=4:r=10', '-f', 'lavfi', '-i', 'sine=d=4', '-pix_fmt', 'yuv420p', film]);
    writeFileSync(log, '');
    const calls = () => readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as { code: string; at: number });
    let later = 0;
    const reels = new Reels(there, [process.execPath, path.resolve('tests/fixtures/fake-reader.mjs'), film, log], 700, () => Date.now() + later);
    const material = new Material({ editor: () => ffmpeg, ear: { ready: () => true, words: async () => [{ text: 'Wedge', at: 0.2 }, { text: 'it', at: 0.5 }, { text: 'first.', at: 0.8 }] }, letters: () => path.resolve('resources/captions.ttf'), folder: path.join(root, 'kept') });
    let place = '';
    const take = async (r: Reel) => {
      place = r.film;
      assert.ok(existsSync(place));
      assert.ok((await material.glance(r.film, never()))!.length > 1000);
      return toldReel(r, await material.once(r.film, never()));
    };
    const [told] = await Promise.all([reels.read('potteryReel', ffmpeg, take, never()), reels.read('secondReel1', ffmpeg, async () => null, never())]);
    assert.match(told, /reel\/potteryReel\//);
    assert.match(told, /By A Potter @potter, from 2025-08-20, 19,870 likes, 12 comments/);
    assert.match(told, /Three mistakes with clay/);
    assert.match(told, /Wedge it first\./);
    assert.ok(!existsSync(place), 'nothing of it stays');
    assert.ok(!existsSync(path.join(root, 'kept')), 'and nothing is remembered');
    const [a, b] = calls();
    assert.ok(b.at - a.at >= 650, `${b.at - a.at} ms between two`);

    await assert.rejects(reels.read('photoPost12', ffmpeg, take, never()), /no video/);
    await assert.rejects(reels.read('closedReel1', ffmpeg, take, never()), /never signs in/);
    await assert.rejects(reels.read('closedReel2', ffmpeg, take, never()), /never signs in/);
    const before = calls().length;
    await assert.rejects(reels.read('potteryReel', ffmpeg, take, never()), /leaves it alone for 60 more minutes/);
    assert.equal(calls().length, before, 'nobody is asked while it rests');
    later = 61 * 60_000;
    await reels.read('potteryReel', ffmpeg, take, never());

    const stop = new AbortController();
    later += 60_000;
    const slow = reels.read('slowReel123', ffmpeg, take, stop.signal);
    setTimeout(() => stop.abort(), 1200);
    await assert.rejects(slow, /stopped/);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  }
});

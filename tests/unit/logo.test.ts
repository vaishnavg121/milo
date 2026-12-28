import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { AppIcon } from '../../src/main/appIcon';
import { ICON_SIZES, drawLogo, iconFile } from '../../src/main/logo';
import { defaultStudio, palettes, type ThemeStudio } from '../../src/shared/appearance';
import { LOGO, LOGO_HEIGHT, LOGO_WIDTH, logoColours } from '../../src/shared/logo';

const themed = (id: string): ThemeStudio => {
  const p = palettes.find((x) => x.id === id)!;
  return { ...defaultStudio, palette: p.id, colors: p.colors, accentMode: p.tones };
};

test('the logo is the one of the phone app, dot for dot and in its colours', () => {
  const colours = logoColours(defaultStudio);
  const cells = (boxes: { x: number; y: number; width: number; colour: string }[]) => boxes.flatMap((b) => Array.from({ length: b.width }, (_, i) => `${b.x + i},${b.y} ${b.colour}`)).sort();
  const xml = readFileSync('phone/android/app/src/main/res/drawable/milo.xml', 'utf8');
  const phone = [...xml.matchAll(/fillColor="(#\w+)"\s+android:pathData="([^"]+)"/g)].flatMap(([, colour, path]) =>
    [...path.matchAll(/M(\d+),(\d+)h([\d.]+)v/g)].map(([, x, y, w]) => ({ x: Number(x) - 3, y: Number(y) - 10, width: Math.floor(Number(w)), colour })));
  assert.deepEqual(cells(LOGO.map((b) => ({ ...b, colour: colours[b.ink] }))), cells(phone));
  assert.equal(Math.max(...LOGO.map((b) => b.x + b.width)), LOGO_WIDTH);
  assert.equal(Math.max(...LOGO.map((b) => b.y)) + 1, LOGO_HEIGHT);
});

test('the icon file holds every size, and the one that comes with Milo is up to date', async () => {
  const colours = logoColours(defaultStudio);
  const file = iconFile(colours);
  assert.deepEqual(file, readFileSync('resources/brand/milo.ico'), 'run `pnpm brand`');
  assert.equal(file.readUInt16LE(4), ICON_SIZES.length);
  for (const [i, size] of ICON_SIZES.entries()) {
    const at = 6 + i * 16;
    const picture = await loadImage(file.subarray(file.readUInt32LE(at + 12), file.readUInt32LE(at + 12) + file.readUInt32LE(at + 8)));
    assert.deepEqual([picture.width, picture.height], [size, size]);
  }
  const pen = createCanvas(128, 128).getContext('2d');
  pen.drawImage(await loadImage(drawLogo(128, colours)), 0, 0);
  const seen = new Set(Array.from({ length: 128 * 128 }, (_, i) => pen.getImageData(i % 128, Math.floor(i / 128), 1, 1).data).filter((d) => d[3] === 255).map((d) => `#${[...d.slice(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join('')}`));
  for (const colour of Object.values(colours)) assert.ok(seen.has(colour.toLowerCase()), colour);
});

test('the icon follows the theme, and only shortcuts to this Milo change with it', () => {
  const folder = mkdtempSync(join(tmpdir(), 'milo-icon-'));
  try {
    const used: string[] = [];
    const program = 'C:\\Apps\\Milo\\Milo.exe';
    const links: Record<string, { target: string; icon?: string }> = { a: { target: program.toLowerCase(), icon: '' }, b: { target: 'C:\\Other\\Milo.exe', icon: '' }, broken: { target: '' } };
    const files = Object.keys(links).map((n) => join(folder, `${n}.lnk`));
    files.forEach((f) => writeFileSync(f, ''));
    const name = (f: string) => f.slice(folder.length + 1, -4);
    let writes = 0;
    const icon = new AppIcon({
      folder: join(folder, 'icon'), own: 'own.ico', use: (path) => used.push(path),
      shortcuts: {
        files: [...files, join(folder, 'missing.lnk')], program,
        read: (f) => {
          if (name(f) === 'broken') throw Error('unreadable');
          return links[name(f)];
        },
        write: (f, to) => {
          writes++;
          links[name(f)].icon = to;
        },
      },
    });
    icon.set(defaultStudio, false);
    assert.deepEqual([used, writes, icon.path], [[], 0, 'own.ico']);
    icon.set(themed('rose'), false);
    const rose = icon.path;
    assert.match(rose, /milo-[0-9a-f]{12}\.ico$/);
    assert.deepEqual(readFileSync(rose), iconFile(logoColours(themed('rose'))));
    assert.deepEqual([used, links.a.icon, links.b.icon], [[rose], rose, '']);
    icon.set(themed('rose'), false);
    assert.equal(writes, 1, 'nothing changes twice');
    icon.set(themed('sky'), false);
    assert.deepEqual(readdirSync(join(folder, 'icon')).map((f) => join(folder, 'icon', f)), [icon.path]);
    icon.set(defaultStudio, true);
    assert.deepEqual([icon.path, links.a.icon, existsSync(rose)], ['own.ico', program, false]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

// Makes resources/drawings.json: flat drawings of things for Milo's videos, from Microsoft's Fluent Emoji (MIT).
// node scripts/make-drawings.mjs <folder of the unpacked npm package @iconify-json/fluent-emoji-flat 1.2.6>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const set = JSON.parse(readFileSync(path.join(process.argv[2], 'icons.json'), 'utf8'));
const groups = JSON.parse(readFileSync(path.join(process.argv[2], 'metadata.json'), 'utf8')).categories;
const skip = new Set(['Symbols', 'Flags', 'Smileys & Emotion'].flatMap((g) => groups[g] || []));
const out = {};
for (const [name, { body }] of Object.entries(set.icons)) {
  // One of each person, and no signs, faces, clocks of every hour, or pictures with gradients.
  if (skip.has(name) || /-(dark|light|medium)$|button|-oclock|-thirty|-face\b|^face|skin|hand|finger|pistol|knife|bomb|cigarette|coffin/.test(name) || /gradient|filter|<image/i.test(body)) continue;
  out[name] = body;
}
writeFileSync('resources/drawings.json', JSON.stringify(out));
console.log(Object.keys(out).length, 'drawings');

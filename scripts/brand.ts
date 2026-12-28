/** Makes Milo's icon and logo pictures from his own drawing (src/shared/logo.ts), in the colours of the first theme. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { defaultStudio } from '../src/shared/appearance';
import { logoColours } from '../src/shared/logo';
import { drawLogo, iconFile } from '../src/main/logo';

const colours = logoColours(defaultStudio);
mkdirSync('resources/brand', { recursive: true });
writeFileSync('resources/brand/milo.ico', iconFile(colours));
for (const size of [32, 128, 512]) writeFileSync(`resources/brand/milo-${size}.png`, drawLogo(size, colours));
console.log('Made the icon and three pictures in resources/brand.');

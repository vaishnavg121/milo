# Milo's logo

Milo the dinosaur as pixel art, waving, on a dark ground: the same logo as the phone app's launcher icon
(`phone/android/app/src/main/res/drawable/milo.xml`). It is not a file of its own but comes from his drawing
(`src/renderer/src/mascot/sprite.ts`) through `src/shared/logo.ts`, and a unit test compares it with the phone's.

- `milo.ico`: the icon of the program, the installer and a new shortcut, in Milo's green, from 16 to 256 pixels.
- `milo-32.png`, `milo-128.png`, `milo-512.png`: the same as pictures.

Make them again with `pnpm brand` after a change to the drawing or to the first theme's colours. While Milo runs,
`src/main/appIcon.ts` draws the icon in the colours of the chosen theme.

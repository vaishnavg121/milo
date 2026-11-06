# Milo identity

The original Milo **folded-M** mark is a continuous geometric ribbon: two tool paths converge in a central fold and continue as a pair of stable stems. Its recognizable silhouette uses a single amber fill, with an optional warm-charcoal tile. It is original vector artwork created for this application; no stock or generated bitmap is required.

- `milo.svg`: master application tile, 64-unit grid.
- `milo-mark.svg`: transparent amber symbol.
- `milo-light.svg`: light-surface tile variant.
- `wordmark.svg`: independent vector lettering treatment; the application uses a compact Segoe UI wordmark with an amber terminal dot.
- `milo-{16,24,32,48,64,128,256,512,1024}.png`: generated raster exports.
- `milo.ico`: seven embedded PNG resolutions, including 16, 32, 64, and 256 pixels.

Regenerate using `pnpm brand`. The Node/Sharp script creates the PNGs, builds the ICO directory directly, and copies SVGs to the renderer. The same icon supplies window, executable, installer, uninstaller, and shortcut identity. Source assets and reproducible outputs are committed. Avoid gradients in the transparent symbol and do not modify the internal proportions independently.

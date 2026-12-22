# Milo identity · Dino Prompt

The original Dino Prompt mark pairs a compact dinosaur silhouette with a terminal underscore. A square eye counter and restrained rounded tile keep the character precise and readable. It is code-native vector artwork created for Milo.

Three directions were explored in `directions.svg`: **Dino Prompt** is the selected, recognizable developer companion; **M Dino** emphasizes a letterform but has a less distinctive silhouette; **Terminal Fossil** emphasizes brackets and a spine but feels less personal. Dino Prompt supplies the sidebar, assistant avatar, loading state, empty conversation, window icon, executable, installer and shortcuts. No mascot wallpaper is used.

- `geometry.json`: canonical 64-unit symbol geometry, imported by the React Brand component and asset generator.
- `milo.svg`: graphite application tile with a warm white symbol.
- `milo-mark.svg`: transparent monochrome symbol using `currentColor`. Set its color to the surrounding text color.
- `milo-light.svg`: light-surface tile with a charcoal symbol.
- `wordmark.svg`: existing independent vector wordmark; the application uses compact Segoe UI lettering.
- `milo-{16,24,32,48,64,128,256,512,1024}.png`: raster tile exports.
- `milo.ico`: seven embedded PNG resolutions, from 16 to 256 pixels.

Regenerate with `pnpm brand`. The Node/Sharp script generates both tile variants, the monochrome symbol, direction sheet, PNGs and ICO, then copies SVG assets to the renderer. Keep proportions and the eye counter intact. Use the tile for Windows icons and the monochrome symbol within the interface. At 16 pixels, preserve the filled silhouette rather than adding outlines or facial detail. Keep clear space of at least one eighth of the symbol width; avoid gradients, shadows, stretching, extra colors and decorative repetition.

The UI defaults to solid graphite, quiet borders and one accent. Theme Studio continues to supply all user-selected palettes, accents and effects; the mark follows text color so it works across saved light, dark and custom themes.

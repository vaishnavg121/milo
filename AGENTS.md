# Milo

Milo is an Electron desktop app. Keep privileged code in `src/main`, expose only validated
operations through `src/preload`, and keep React in `src/renderer`. Do not add provider or
terminal execution before the relevant milestone. Linked directories are metadata only:
never write to or delete their contents. Run type checking, repository tests, and Electron
journey tests before committing functional changes. Keep generated data and release binaries
out of Git. Brand assets are reproducible with `pnpm brand`.

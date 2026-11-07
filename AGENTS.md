# Milo

Milo is an Electron desktop app. Keep privileged code in `src/main`, expose only validated
operations through `src/preload`, and keep React in `src/renderer`. v0.3 explicitly permits
filesystem editing and user-controlled PowerShell only inside an explicitly opened workspace.
Project links remain metadata: removing a project must never remove its source files.
Do not add provider/AI command execution. Keep terminal sessions out of untrusted content.
Run type checking, repository tests, and Electron
journey tests before committing functional changes. Keep generated data and release binaries
out of Git. Brand assets are reproducible with `pnpm brand`.

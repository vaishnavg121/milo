# Milo

Milo is an Electron desktop app. Keep privileged code in `src/main`, expose only validated
operations through `src/preload`, and keep React in `src/renderer`. v0.3 explicitly permits
filesystem editing and user-controlled PowerShell only inside an explicitly opened workspace.
Project links remain metadata: removing a project must never remove its source files.
v0.4 permits only the supported OpenCode v2 integration for explicitly opened workspaces,
with provider-backed approvals for edits/shell, denied external-directory/subagent access,
and credentials confined to main/OpenCode. No other agents or Jev integration.
Keep terminal/agent sessions out of untrusted content and use disposable test repositories.
Run type checking, repository tests, and Electron
journey tests before committing functional changes. Keep generated data and release binaries
out of Git. Brand assets are reproducible with `pnpm brand`.

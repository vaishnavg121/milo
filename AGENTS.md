# Milo

Milo is an Electron desktop app. Keep privileged code in `src/main`, expose only validated
operations through `src/preload`, and keep React in `src/renderer`. v0.3 explicitly permits
filesystem editing and user-controlled PowerShell only inside an explicitly opened workspace.
Project links remain metadata: removing a project must never remove its source files.
v0.4 permits only the supported OpenCode v2 integration for explicitly opened workspaces,
with provider-backed approvals for edits/shell, denied external-directory/subagent access,
and credentials confined to main/OpenCode. v0.7 additionally permits the official Antigravity
CLI ACP adapter for explicitly opened workspaces. Keep its credentials in the native CLI,
store its session IDs separately, and block execution until workspace/tool restrictions
are verified for the installed interface. No Jev integration.
Keep terminal/agent sessions out of untrusted content and use disposable test repositories.
Run type checking, repository tests, and Electron
journey tests before committing functional changes. Keep generated data and release binaries
out of Git. Brand assets are reproducible with `pnpm brand`.

The official repository is `https://github.com/vaishnavg121/milo`. Keep it private unless the
owner requests public visibility. Commit meaningful verified steps with the configured author.
Inspect the staged diff for secrets and push to the authorized default branch. Verify the remote
commit after each push. Preserve existing history and use ordinary fast-forward pushes.

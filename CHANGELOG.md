# Changelog

## 0.9.1

- Switch agents within one conversation. Choosing another runtime shows a short handoff of what will be passed on (objective, your instructions verbatim, recent messages, changed files, recorded tool results, possibly incomplete operations), with the exact text to review or edit; it goes once, with your next message. Returning to an earlier agent resumes its own session with only what changed since.
- Keep one native session, model choice and turn record per runtime in each conversation (database v6, rows copied unchanged).
- Connect once: Milo re-checks previously signed-in runtimes after a restart and checks an installed runtime by itself before ever showing Connect. Missing CLIs can be installed from their Connect overlay; OpenCode connects inside the picker.
- Save turns that are running when Milo closes as interrupted, and leave no runtime process behind.
- Fix a Codex model choice carrying over to Claude Code, a runtime's events reaching a replaced turn record after a switch, and Open CLI doing nothing right after a sign-in or sign-out.

## 0.9.0

- Add Cursor as the fifth runtime through its official ACP server (`agent acp`):
  - Milo reuses the CLI's own sign-in (`cursor_login`), reads status and plan from `agent status/about`, signs out with `agent logout` and verifies, and keeps an optional API key for the Cursor child only.
  - Models come from Cursor itself, with each model's effort shown as fixed by Cursor.
  - Sessions resume, Stop is confirmed, and failures Cursor reports as text become classified errors.
- Run Cursor in Chat mode only (its read-only Ask mode). Work mode stays blocked: in Agent mode Cursor's edit tool wrote outside the open folder without asking, even with its sandbox on. Cursor can still be opened in a Work terminal tab.
- Allow Chat mode while Work mode is blocked, with the reason shown in the composer and Settings.
- Database v5 widens runtime sessions to Cursor and copies every row unchanged.
- Add a model availability matrix built from each runtime's own metadata (`docs/MODEL_AVAILABILITY_MATRIX.md`).

## 0.8.2

- Keep the message box still from typing to the end of a turn (0 px movement at 100% and 200% zoom): the history scrolls in its own frame, follows new output unless you scroll up ("Jump to latest"), and Send/Stop share one footprint.
- Give every turn one real end, for every runtime: "No response from … yet" with Retry after a documented quiet period, Stop that ends only when confirmed (or after a timeout, said honestly), and a classified, saved error when a runtime crashes or exits. OpenCode no longer leaves "Waiting for abort…" up.
- Model picker: loading, error and Retry; a chip that shows what will run; thinking levels from the chosen model; per-chat choices, per-runtime defaults, favorites and recents that persist and are pruned; reasons and actions for runtimes that cannot run; search across runtimes; full keyboard use; Refresh models in Settings.
- Accounts: one evidence-based status per runtime in main, pushed to every view; one shared account panel in the Connect dialogs, Settings and the picker footer, with verified sign-out, a guided change of account and API-key management. Signing out stops that route's runs with a note and keeps conversations and keys.

## 0.8.1

- Enable running Claude Code 2.1.332 from Milo: its live restriction checks passed (Chat mode cannot edit, writes outside the open folder are refused, a denied command does not run, an inherited API key cannot switch the account), and a resumed session keeps its memory.

## 0.8.0

- Add Codex (official CLI, `codex app-server`) and Claude Code (official CLI, headless stream-json) as coding runtimes next to OpenCode and Antigravity: install guidance, the CLIs' own sign-in, API-key routes stored with DPAPI, models and thinking levels, Chat (read-only) and Work modes, approvals, Stop, diffs, usage, resume after restart, and Work terminal profiles.
- Build every CLI environment from an allowlist so an inherited key or endpoint can never switch the account or billing; refuse dangerous modes in every argument builder.
- Keep execution blocked per CLI version until live restriction checks pass: Codex 0.172.0 passed; Claude Code waits for its CLI to be signed in.
- Store runtime sessions in a new forward-only table (database v4) without touching existing data.

## 0.7.7

- Open Antigravity CLI as a normal Work tools terminal tab in the open folder, focused and ready for its own trust prompt; repeated requests focus the running tab.
- Run Google sign-in for the CLI in an 'Antigravity sign-in' Work tab from a stable Milo folder instead of a terminal inside the Connect dialog.
- Add Antigravity CLI to the + Terminal menu, with Restart and Close after the CLI exits and a confirmation before closing a running one (the whole process tree is ended).
- Ask for a folder instead of starting the CLI in a temporary directory.

## 0.7.6

- Connect Antigravity from the model picker in one dialog: Gemini API key, Gemini Enterprise Google sign-in, or the CLI's own personal sign-in, with the draft and picker kept in place.
- Run Google sign-in for the official CLI (`agy acp --login`) in a real Milo terminal, open its own link in the system browser, and finish from the CLI's exit code.
- Sign out and change account through the official ACP `logout` method, verified by a fresh server, after confirmation.
- Always authenticate Milo's ACP sessions explicitly: the CLI otherwise falls back to the stored personal sign-in, which Google does not allow third-party apps to use.
- Discover the CLI through the live Windows system PATH as well as the user PATH and default folder.
- Replace synthetic account tests with journeys that drive the real main process against a stand-in CLI.

## 0.7.5

- Coordinate Antigravity installation, cancellation, retry, and the standalone CLI handoff across Settings and onboarding.
- Reuse a running setup console when Windows recognizes the original process.
- Separate API-key acknowledgment from model discovery and discard metadata returned for a replaced key.
- Connect the existing development history to the official private GitHub repository.

## 0.7.4

- Launch the official Antigravity CLI for Google account setup, sign-out, and account changes after appropriate confirmation.
- Keep Google’s browser flow and shared account state in the standalone CLI.

## 0.7.3

- Guide Antigravity API-key setup and restore the composer’s model picker after verification.
- Use one composer picker for OpenCode and Antigravity, with supported thinking levels and separate account settings.

See the versioned reports and [Git history](https://github.com/vaishnavg121/milo/commits/main/) for earlier changes.

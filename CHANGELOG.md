# Changelog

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

# Milo 0.11.0-stage-a.5 report

A stabilization version. It fixes faults found by repeated full test runs on Windows and adds no features. Auto Mode is still only a simulator.

## What was fixed

- **Typed text.** Text typed while the previous message was still being sent was cleared together with it. It now stays.
- **Saving files.** Windows refuses to replace a file while another program has it open, and Milo failed at once. It now retries for up to about 1.6 seconds and checks for outside changes each time. A save requested during another save runs after it instead of being ignored.
- **Claude Code replies.** Milo could end a turn before reading all of the output, which cut off the reply and showed an error.
- **Workspace Hub.** Refresh could be ignored when a quicker background update finished first.
- **Workspace errors.** An automatic Git refresh cleared errors before they were read.
- **Closing.** After Milo had saved everything and its window had gone, Electron's own shutdown sometimes crashed or stalled, which left Milo running unseen. Milo now ends its process once its own cleanup has finished, so a normal close reports exit code 1 on Windows.

## Verification on Windows

These results are for commit `4ba3f1d`. Later commits in this version change documentation only.

| Check | Passed | Failed | Skipped |
| --- | --- | --- | --- |
| Type check | clean | | |
| Unit tests | 330 | 0 | 0 |
| Desktop tests | 78 | 0 | 2 |
| Packaged app tests | 36 | 0 | 4 |

No test was re-run in this round. The two desktop skips are audit-only, and the four packaged skips are live tests that must be switched on. Earlier rounds had failures: some were the faults above, others were tests that depended on timing. Both were corrected.

Closing was also checked 40 times on the packaged app, 20 of them with a terminal open. The slowest close took 168 ms. Nothing was left running, and the database passed its integrity check every time.

## Known limits

- **One crash while closing remains.** In `tests/desktop/journeys.spec.ts`, Milo is closed immediately after it blocks a page from opening an outside address. Electron then crashed with `0xC0000005` in the last two rounds. The test still passes, because it does not check how Milo exits. The cause is not confirmed.
- **The full hang was never caught with detailed logging.** Its cause is inferred from crashes and one slow close at the same point. It did not return in the 172 closes of the final desktop and packaged runs.
- **The model picker closed by itself once** in an early desktop run. It was not reproduced in 30 attempts on Linux.
- **Agents were stand-ins.** No prompt was sent to a real Codex, Claude Code, Cursor, OpenCode or Antigravity account in this version. Live checks are left to the owner.
- Cursor remains Chat only, and Antigravity chat and work remain blocked.

## Installer

- `Milo-Setup-0.11.0-stage-a.5-x64.exe`, 180,144,948 bytes, not signed.
- SHA-256 `e58f2759e8d1f9993a9cb42f296e810329696d9adce5a0fb6536d832739a08ac`.
- It was built and its unpacked app was tested. The installer itself was not run, and the installed copy of Milo was not updated.

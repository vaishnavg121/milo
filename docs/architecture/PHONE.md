# Milo on the phone

The phone app talks to the agents and steers Milo mode **through Milo on the computer**. Nothing runs on the phone or in a cloud: the computer must be on, and Milo must run there (its window may be closed).

## Parts

| Where | What |
|---|---|
| `phone/` | The Android app (Capacitor). It shows the desktop's own React components with the desktop's own style files; `phone/src/phone.css` only fits them to a small screen. |
| `phone/src/bridge.ts` | `window.milo` on the phone: the same interface as the preload bridge, answered by the computer. |
| `src/main/phone/desk.ts` | **Everything a phone may see and do.** What is not listed here is refused by the computer. |
| `src/main/phone/phoneService.ts` | Pairing, the list of phones, sessions, following changes. |
| `src/main/phone/pipes.ts` | The two ways in: a WebSocket server on the own network, and the line to the relay. |
| `src/shared/phoneChannel.ts` | The encryption. |
| `src/main/phone/network.ts` | Reads whether Windows lets phones in. |
| `relay/` | A Cloudflare Worker for phones on other networks. |

`src/renderer/src/device.ts` has `onPhone`. Desktop components use it to leave out what only the computer can do. That is for clarity; the refusal itself is in `desk.ts`.

## Pairing

1. Phone access is off until the user turns it on in Settings > Phone.
2. The computer shows a QR code: its public key, a one-time code, its addresses and its relay room. The code works once and for five minutes.
3. The phone connects and proves the code. Both screens show the same six digits, taken from the finished key exchange.
4. The user confirms on the computer. Only then is the phone's public key kept.

A phone that was not used for 30 days has to be added again. Removing a phone ends its connection at once. A `milo://` link never replaces a computer the phone already belongs to.

## Encryption

Noise IK (Curve25519, ChaCha20-Poly1305, SHA-256), also at home. The phone knows the computer's key from the QR code, the computer knows the phone's key from pairing. The computer's key lies encrypted for the Windows user; the phone's in Android's secure storage, which is left out of backups. The relay sees a room name, sizes and times.

## Allowed and refused

Allowed: conversations, sending, waiting messages, remembering a line for the project, keeping a finished project as a recipe, stop, agent and model, approvals (with the exact command or files), questions, pictures, known projects and their files (below), plan usage, deleting a conversation (asked on the phone, and refused while an agent works in it), and Milo mode from the first talk to the summary.

With the switch “Phones may change settings” (Settings > Phone, on unless the user turns it off) a phone also has the computer's settings, sign-ins, keys, connections, plugins, skills, memory and videos: see “The computer's settings on the phone”.

Always refused: the terminal, the editor, the browser, the Git tool, changing or deleting files, choosing new folders of Windows, the window itself, and adding or removing phones. A phone does see folder paths of the computer: the project picker shows them and chooses by them, and an approval names the files it is about. The list of conversations leaves them out.

The model sheet previews model names and thinking levels through `phone.catalog` for one conversation and one allowed runtime. A final choice uses the existing switch and choose operations. Only the active plan's reported limits and the conversation's measured context are shown under the composer.

## The computer's settings on the phone

From a.56. The owner's order of 2026-12-31: what is done on one device happens on the other, sign-ins included.

- The phone shows the desktop's own `SettingsView`, `PluginsView`, `SkillsPage` and `VideosPage` (`phone/src/Computer.tsx`). Their requests go through `phone.manage` to the computer's own operations, so there is one set of rules and one place where things are kept.
- `src/shared/phoneManaged.ts` lists the operations a phone may use. `src/main/phone/managed.ts` narrows some of them (a terminal only for a sign-in). What is in neither is refused by the computer.
- **Questions.** Where the computer would open a dialog of Windows, `away.ts` sends the question to the phone. The phone asks again with the answer. Nothing happens before it.
- **Pages.** A page that the computer would open is opened on the phone. A sign-in that returns its answer to `localhost` can only end at the computer: it opens there, and the phone says so.
- **Sign-ins.** Codex with a code to type on its page, Claude Code with a code to paste back, Cursor with a link. The programs on the computer do the sign-in; the phone never holds the account.
- **In step.** The computer counts changes and tells phones (`settings`, `accounts`); an open page reads anew. A change from the phone reaches the computer's window the same way. Texts that are being typed on the other device are lost when the page reads anew.
- **The owner of the phone.** Accounts, keys, installing, deleting and the approval level ask for the fingerprint or PIN first, once in five minutes, if the phone has a lock. This is checked by the phone's app, not by the computer. Against a lost phone: remove it in Settings > Phone.
- Tested with stand-ins only. No real Codex, Claude Code or Cursor account has been signed in from a phone.

## Milo mode on a phone

Inventory before the a.28 project pass (since a.56 the last row and the sign-ins below are possible on the phone, except the terminal and choosing new folders). Both clients render `AutoPanel`, `MiloSetup`, `MiloStage`, `AutoLive`, `AutoControls` and `AutoRecap`. These are the desktop capabilities and the phone gaps found by tracing each control to the computer.

| On the computer | Phone at the start of the pass |
| --- | --- |
| Quick or Discuss first, folder, Git, agents together, free models, weekly limit, skill search | Shared setup, existing folders only. Some labels squeezed. |
| Choose the picker before starting and during work | Both selectors present. Key setup belongs on the computer. |
| Attach a picture, describe an idea, answer questions, revise and approve a plan | Shared conversation and plan. Scripts switch and skill reader need phone rules. |
| Timed stages, animation, active workers and tests, usage, progress log | Shared, but narrow screens depend on horizontally scrolling controls and cards designed for a mouse. |
| Send instructions to the lead or a step, change model and thinking, pause or take over one step and hand it back, see its conversation | Shared actions. Switching agents' conversations can lose the project screen. |
| Pause, continue, stop, change limits, try free agents, choose a saved account | Shared controls except the saved account picker, hidden on the phone. |
| Read the result, pictures, full report, save a recipe and request another round | Shared summary. The computer alone can run a live preview. |
| Choose new folders, sign in, provide secrets, install packages, publish to GitHub, use the terminal, set approvals | Computer only. |

### Results in a.28

- Setup stacks long choices above their fields. The picker works at setup and inside Controls. A phone can explicitly select an already signed-in account for the next turn. `auto.account` checks the saved route against signed-in accounts. Sign-in, account management, approval settings, a terminal, passwords, new folders, publishing and installs stay on the computer. Existing project previews are pictures on the phone.
- Team shows active agents, their output and guide, pause, model and handover actions without a hover. Controls has the primary agent, steps, limits and picker. Progress has usage, checks, attempts, skills, pictures and the log. Android Back closes the panel or returns from an agent conversation. The summary supports feedback, trying another round, the report and saving a recipe. The stage stays in conversation on a phone. Milo moves to the header when the keyboard takes his seat.
- `skills.text` needs a skill on a step in this plan. The computer refuses phone requests to allow scripts. Its own approval and execution rules still apply.
- Tested with simulated agents, a local relay and an Android-sized Chromium window. Covered setup, picker selection shown, budget shown, discussion and an answer, approval, live team, writing guidance, progress and history, opening the model list, pause, continue, summary and saving a recipe. Also checked the phone rules in unit tests. The alternate picker with a real key, a real signed-in account change, applying a model change, a real skill, individual handoffs, sign-in prompts, free-only and Quick end-to-end, live limits, previews and physical Android still need owner testing.

## Files

`src/main/phone/files.ts` lets a phone look at and download the files of the projects that Milo knows. It only reads.

- Only folders in `project.choices`. Every path is resolved first; what leads out of the project, also through a link, is refused.
- Kept back: hidden files and folders, `node_modules` and the like, and names that look like keys or passwords (`PRIVATE` in `autoGit.ts`, the same list that keeps them out of Git). A key inside an ordinary file is not recognised.
- "Newest" looks at most seven folders deep, at 6,000 entries and 2.5 seconds per project. A project that is the whole user folder or a disk is left out there.
- A file travels in parts of 512 KB, up to 200 MB. Each part names the version it belongs to, so two versions never mix.
- On the phone it lies in the app's cache, for a day at most. `MiloFiles.java` saves it into Downloads (Android 10 and newer; older ones share it), opens it in another app or shares it. Web pages are shown as text; "Open" shows them in the browser, without files that lie beside them.

## Finding one's way

`phone/src/pages.ts` keeps the open page in the browser history, so the phone's "back" works. `Sidebar.tsx` holds the conversations and slides over every page. `Bar.tsx` has Home, Chat, Milo and Files, and gives way to the keyboard. Chat is an empty conversation, kept until something is sent (`Start.tsx`).

Home can show the GitHub calendar (only days and the annual count through `phone.contributions`), recent project folders, plan usage and agents at work (`home.agents`). Widgets are opt-in. Their order is saved only on the phone.

## Routines and notifications

The page for routines, what a phone may do there, and how it hears of news while the app is closed: [ROUTINES.md](ROUTINES.md), "On the phone". Android asks for the permission to notify when the user switches it on in Settings.

## Without the computer

The app always opens into its normal screens. `Connect.tsx` comes only when the user taps "Connect your computer". While the computer is away, `Away.tsx` shows one line, and its "Why?" the reasons.

`phone/src/seen.ts` keeps what the computer showed last: the list of conversations, those opened on this phone, their Milo mode and the lists of files, at most 60 entries, in the app's own storage (IndexedDB). It is not encrypted beyond what Android does, and backups are off. A deleted conversation goes when the phone hears of it. Everything goes when the phone is disconnected, or connects and learns that it was removed on the computer. Kept conversations show no running agent and no approvals, because nothing can be answered then.

## The same network, and Windows

Windows keeps other devices away from a program in a public network, or when its firewall has no rule that lets the program in. `src/main/phone/network.ts` **only reads** the kind of network and the rules for Milo's own program, while Settings > Phone is open. It never changes either; the settings explain what the user can do and open the right page of Windows.

"Ready" is shown when nothing stands against it, or once a phone came in this way. If Windows gives no answer, the settings say "Not used yet". Virtual adapters without internet do not count. Not seen: firewalls of other makers, rules that let in only some addresses, and routers that keep devices apart.

## After a change of network

The computer gets another address in another network. The phone keeps the last eight addresses, newest first, and while it has no connection it also asks everyone on its networks over UDP, on the port the computer listens on (`src/shared/phoneFind.ts`). The question and the answer carry a random number and a tag made with the computer's public key, which only paired phones know: others learn nothing and get no answer. An answer gives only an address; the encrypted connection proves who is there. Networks that keep devices apart also stop this, and the relay remains.

## Using another network

1. In Settings > Phone on the computer, pair once on the same Wi-Fi. Compare the six digits before confirming.
2. Open Cloudflare setup from that page. The desktop opens the fixed deployment link in the system browser. The owner signs in and deploys the worker there, or uses an existing relay. Paste the worker's HTTPS origin and choose Save and check. The computer reports success after it received the challenge, answered it and got the relay's acknowledgement.
3. Stay on Wi-Fi until Settings on the phone shows the address. The encrypted welcome updates it, including when the computer removes it. With Milo running and the computer awake, switch the phone to mobile data. Test mobile data checks the Android network, makes a new connection through the relay and asks the paired computer for a reply. The computer checks the actual route of that session. It relies on the app for the network type. The result ends with the session.

Reconnect on the computer reopens the relay and drops established connections so phones can dial back. On the phone, Settings and the offline help can retry both routes and rediscover the computer. If both the address and the network changed before the phone heard, connect on the same Wi-Fi and scan again. Pairing, refusal of unknown phones and encryption apply to every route.

## When the computer does not answer

The computer listens for searching phones by UDP on the same port number as its TCP door (47821, or the one it kept). Windows reserves blocks of UDP ports, so on a random port `NearDoor.open` tries others until both work. A known port is kept even without UDP, because phones have it in their addresses.

Android 17 lets an app reach the own network only after the user allows it (`ACCESS_LOCAL_NETWORK`). `MiloNetwork.java` asks for that before the first connection. While there is no answer and no relay, the phone looks for the reason every few seconds (`phone/src/network.ts`): the permission, mobile data, a computer on which Milo does not listen, or no answer at all. It says what to do. It only knocks at the addresses of the computer it belongs to.

## Staying up to date

The phone follows a state (`watch`), and the computer sends only what changed (`phonePatch.ts`). The connection comes back by itself, first at home, then through the relay. While a phone is connected, the computer does not go to sleep by itself.

## A newer phone app

`phone/src/update.ts` looks at this repository's releases when the app comes to the front, at most every six hours, or when the user asks. A release counts when its tag is `phone-v0.1.<build>`, it has `Milo-phone.apk` with a SHA-256 from GitHub, and its text has a line `Key: <SHA-256 of the signing certificate>`. The desktop app does not take these tags for its own.

`MiloUpdate.java` downloads only from that place, compares the checksum after the download and again before it hands the file to Android. Android asks the user every time, and replaces the app only with one of the same key. If the key differs, Milo says so before downloading anything.

The workflow **Phone app** publishes such a release only when it is run by hand on `main` with "Publish" ticked, and only when the file is signed with Milo's own key.

## Limits

- No message reaches a closed app: that needs Firebase, which is not set up. Then a push would say only "Something needs you".
- OpenCode answers a phone only for the project that is open in Milo's tools.
- Antigravity works on the computer only.
- Voice typing needs the computer: the phone sends the sound over the encrypted connection (`phone.listen`, `phone.hear`), and the computer writes it down with its own model, or at the service chosen there. The phone cannot download the model or change that choice. The keyboard's own microphone works as in any app.
- Enter starts a new line on the phone, because its keyboard has no Shift+Enter.

## Tests

`tests/unit/phone*.test.ts` (encryption, pairing, what is refused), `relay/test`, and `tests/desktop/phone.spec.ts`: the built phone app against the real desktop app, directly and through the relay, with stand-in agents. Build the app first with `pnpm --dir phone build`.

# Milo 0.10.1: UI consistency, layout and interaction polish

No new runtimes, no Jev orchestration and no redesign. The existing interface is kept, made consistent and made to respond.

## 1. Method

- **Audit script:** `tests/desktop/ui-audit.spec.ts`, run with `MILO_UI_AUDIT=1`. It launches the real app with stand-in CLIs and visits these screens:
  - home and chat;
  - the picker (Codex and OpenCode);
  - the handoff panel, plain and with Custom and Review open;
  - Settings reached from the picker;
  - every Settings page, and every AI & Agents section;
  - Jev, the Playground and the Auto Mode preview;
  - 1024×768 windows, 125% and 150% zoom, and the light theme.
- **Measurements:** each screen also records horizontal overflow, stretched buttons, controls outside the window and clipped text.
- **Screenshots:** captured with Electron's own `capturePage()`. Playwright's screenshot mis-scales under Electron's zoom factor; this was verified by measuring the DOM directly.
- **Evidence:** kept locally, not in Git.
  - `artifacts/ui-polish/baseline/` holds the 0.10.0 screens.
  - `after-1` … `after-9` hold each iteration.
  - `artifacts/ui-polish/comparison.html` is the before-and-after board.

## 2. Defects found in the baseline (seen on screen)

| # | Defect | Where |
| --- | --- | --- |
| 1 | Content flush against the card edge (no inner padding) | Codex, Claude Code, Cursor, Antigravity and Jev cards |
| 2 | Buttons touching each other (no gap in `.settings-actions`) | Account actions, Jev actions, Antigravity actions |
| 3 | Destructive action beside ordinary ones, same look | Sign out, Remove key, Delete all |
| 4 | Cards nested in cards (bordered account panel, bordered question fieldsets) | Runtime cards, Jev Playground |
| 5 | Inputs and selects about 1,100 px wide on wide windows | Jev, Playground, Auto Mode preview |
| 6 | Disabled primary looked like an active light button | Run evaluation |
| 7 | "Learn why" opened the top of AI & Agents, not the runtime's section; no highlight | Picker → Settings |
| 8 | Two return buttons ("Back to conversation" and "Return to model picker") | Settings from the picker |
| 9 | Runtime tabs wrapped, leaving "Cursor" alone on a second row | Model picker |
| 10 | Popover buttons lost their variant (primary Continue looked secondary) and press feedback (a generic `.composer-popover button` rule outranked `.button-primary`) | Handoff panel, every picker |
| 11 | Handoff strategies wrapped (Custom alone); Continue and Cancel scrolled out of view with Custom or Review open | Handoff panel |
| 12 | The Settings section list kept a full column at narrow widths and zoom, squeezing content to about 340 px (breakpoints used the window width, not the space left beside the app sidebar) | Settings at 1024×768, 125% |
| 13 | Most buttons outside `.button` had no press feedback at all | Composer, header, toolbars |

## 3. What changed

### Shared system (`src/renderer/src/styles/interaction.css`, loaded last)

- **Motion tokens:**

  | Token | Value |
  | --- | --- |
  | hover | 90 ms |
  | press | 55 ms |
  | release | 150 ms, with a slight settle `cubic-bezier(0.3, 1.35, 0.55, 1)` |
  | menus | 130 ms |
  | dialogs | 180 ms |

  Nothing waits for an animation: the action runs on click.
- **Buttons:**
  - hover lifts 1 px with a soft shadow;
  - press scales to 0.965 at once and releases with a short settle;
  - focus outline is always visible;
  - disabled is 45% opacity with no motion;
  - busy (`aria-busy`) shows a spinner and ignores clicks;
  - `aria-pressed` shows the selected state;
  - destructive actions (`data-tone="destructive"`) are restrained and set apart.
- **Dense rows** (options, menus, navigation, sidebar rows) get background feedback only, with no scaling.
- **Every other button** gets quick colour changes and a brightness press. Standalone action buttons (composer, header and toolbar buttons, segmented controls, the model chip, window buttons) also press down slightly.
- **Reduced motion:** follows the Windows setting and Milo's own preference through a new `data-reduced-motion` attribute. Movement stops, but colour and outline feedback stay.

  This keeps it apart from Theme Studio's "motion", which controls animated backgrounds and defaults to off. An early version of this release conflated the two and would have removed press feedback for most users; this was caught by the new test.
- **Action rows** have an 8 px gap and content-sized buttons. A destructive action gets extra space.
- **Settings cards:**
  - standard inner padding;
  - no cards inside cards;
  - fields capped at 560 px, text areas full width;
  - headings and descriptions on one rhythm.

### Settings

- **Collapsing by its own width:** Settings collapses on its own width through a container query, so the section list becomes the compact selector when the content would be too narrow, whatever the sidebar takes.
- **Targeted navigation:**
  - The picker's runtime links ("Learn why", Connect / Install via Settings) open the exact section: `#runtime-management`, `#antigravity-management`, `#codex-management`, `#claude-code-management`, `#cursor-management`.
  - "Browse other models" opens `#provider-management`.
  - The target is revealed once it has actually rendered and laid out. This uses a MutationObserver plus two animation frames, not a timer.
  - The target is then scrolled to the top of the content area, focused, and briefly highlighted (1.6 s, none under reduced motion). Your own scrolling cancels the wait.
- **Return:** one return button ("Back to conversation", in the header). It reopens the picker, for all runtimes, with the draft untouched.

### Jev settings and Playground

- **Connection:** grouped as provider and model; then the key with Show/Hide and Save or Replace; then Test connection (busy state), Documentation and Get a key (quiet), and Remove key (destructive, with confirmation). Show/Hide applies only to what you are typing; a saved key is never shown.
- **Playground:**
  - each question is a compact row (name, type, Remove) with its text below, marked by a left rule instead of nested boxes;
  - Run is the primary action, with a busy state;
  - Delete all asks for confirmation;
  - raw JSON and the request preview scroll within bounds.
- **Functionality:** unchanged.

### Picker and handoff panel

- **Picker:**
  - 440 px wide (was 400);
  - the five runtimes fit on one row, wrapping evenly only when the window is really narrow;
  - the list scroll is contained.
- **Handoff panel:**
  - strategies in a 2×2 grid;
  - "Review context" is an inline link;
  - Continue (primary), Continue current task, and Cancel (quiet, at the end) sit in a bar that stays visible when Custom or Review is open;
  - the review textarea and message list are bounded.
- **Context logic and permissions:** unchanged.

## 4. Verified (screenshots in `artifacts/ui-polish/after-9/`)

- **Cards:** the Codex, Claude Code, Cursor, Antigravity and Jev cards are padded, with spaced actions and Sign out set apart.
- **Picker → "Learn why" (Antigravity):** lands on the Antigravity section, focused and highlighted, with AI & Agents selected. "Back to conversation" restores the picker and the draft.
- **Handoff panel:** both plain and with Custom and Review open, the actions stay reachable.
- **1024×768 at 125%:** Settings collapses to the compact selector, with no sideways scrolling.
- **1024×768 at 150%:** the picker sits fully inside the window, all five runtimes on one row, with no inner sideways scrolling.
- **Light theme (via Settings → Appearance):** all surfaces are readable, and hover, selected and destructive states are visible.

## 5. Tests

| Suite | Result |
| --- | --- |
| Type check | clean |
| Unit | **226 passed, 0 failed** |
| New Electron journeys (`tests/desktop/ui-polish.spec.ts`) | **3 passed**: press scale and release, disabled inert, keyboard activation, reduced motion; picker → exact section (in view, highlighted or focused, nav state) → back with draft and picker; Settings without sideways scroll or clipping at 1024×768 at 100% and 125%, picker inside the window at 150% |
| Full Electron suite (final code) | **52 passed, 0 failed, 2 skipped** (the two opt-in audit runs; the polish audit passed when run on purpose) |
| Packaged (`release/win-unpacked`) | **30 passed, 0 failed, 4 skipped** (opt-in live Antigravity and Codex checks); the new packaged polish check passed three runs in a row |

**Regressions caught during this work, both fixed:**
1. **Context menu painted under the next row:** a resting `transform: translateZ(0)` on buttons, then a press filter on sidebar rows, made each row its own layer, so a row's context menu painted under the next row. `hardening.spec.ts` caught it; bisected by building without the stylesheet, then without single rules. Rows now use background feedback only.
2. **Press feedback disabled by default:** the motion-attribute conflation described in section 3.

**Flaky, unrelated:** a typed title once read "Helloo"; one editor-restore check once timed out under load. Both passed on reruns.

## 6. Not verified / limits

- **Recordings:** interactions are verified by automated measurement (computed transforms during press and after release) and screenshots, not by video recordings. Video was not kept, to avoid large files.
- **Windows display scaling:** checked only at this machine's 125% (screenshots are 1.2×). Other system scale factors were not tested.
- **Split-screen layouts:** not tested separately. 1024×768 with 125% and 150% zoom stands in for narrow windows.
- **Theme Studio custom palettes and animated backgrounds:** use the same tokens but were not screenshotted one by one.
- **Untouched views:** the terminal, browser, editor and Git panels were not restyled beyond the shared button feedback. Their existing journeys pass.

## 7. Commits

| Commit | Change |
| --- | --- |
| `31172e9` | Normalize Settings cards, action rows and the handoff panel |
| `c6a19e5` | Open the exact Settings section from the picker and make every control respond |
| (release commit) | Version 0.10.1 and this report |

All pushed to `origin/main` with ordinary fast-forward pushes; `HEAD` was compared with `origin/main` after each.

## 8. Release

- **Installer:** `release\Milo-Setup-0.10.1-x64.exe`, 153,731,536 bytes.
- **SHA-256:** `54f996448359e801ab518760f69f85283fea67a1d7164d1f2cc70e3c456ca48f`.
- **Signing:** not code-signed, as in earlier releases.
- **Install over 0.10.0:** not run on this machine (it would change your installed app). The data format is unchanged from 0.10.0, so no migration is involved.

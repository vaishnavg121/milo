# Routines

Work that Milo repeats at the times the user chose: news in the morning, practice questions from notes, a report every Friday. The user says what
they want, answers a few questions once, checks one page, tries it, and switches it on. This page says how it works and which rules hold.

**Built so far: version 1, and version 2 (the phone), which is not tested yet.** Results stay in Milo and in a folder. The plan has three more versions: posts
on LinkedIn and X, videos, and publishing videos. Do not start a version before the owner has seen the one before.

## The parts

| Part | Where |
| --- | --- |
| Times, missed times, when a "ready by" begins. Pure, without a clock of its own | `src/main/routines/schedule.ts` |
| What the model is asked while planning, what each run tells its agents, the questions about rules | `src/main/routines/planner.ts` |
| The routines themselves: planning, clock, runs, what waits for the user | `src/main/routines/service.ts` |
| Types, the rules with their choices, the limits | `src/shared/routines.ts` |
| The page | `src/renderer/src/views/Routines.tsx`, `styles/routines.css` |
| The work of a run | Milo mode: `AutoService.start` with `options.routine`, and `think`, `without`, `busy` |

## The rules, and where they are kept

- **Milo keeps the rules, not the model.** `RULES` holds each question, its choices and Milo's suggestion (the first one). They are settings; the clock
  in `service.ts` follows them. No model reads or bends them.
- **Nothing runs before the user's yes**, and a trial comes first on the page. A trial leaves nothing outside of the routine's own folder.
- **A change by words is shown before it counts**, and counts from the next run. New times never catch up on old ones.
- **Two or three questions at a time**, each with a suggestion; "Use your suggestions for the rest" ends them. The model asks once about the work itself.
  Questions about rules are Milo's own texts and need no model. A new routine starts with the rules of the last one.
- **Milo asks for the folder, not the model.** When a wish needs files of the user, the plan names them (`needs`), and the page shows a button to choose the folder. Without one the
  approval says so: "This is right, without a folder".
- **Planning waits for models at their limit** (`again`). The page says so, the clock tries again by itself, also after a restart, and "Try again now" or other models do it at once.
- **The user's folders are only copied** (`bring`): fresh for each run into `input/`, without secrets (`PRIVATE` in `autoGit.ts`), up to 2,000 files and
  200 MB. A folder of the user's Obsidian vault is refused, because notes go to agents only by the vault's own rules (VAULT.md).
- **A run never posts, sends or signs in.** That is true for every agent of Milo mode; the planner says so to the user when they want it.
- **Spending:** a run is a project of Milo mode with the team and the budget the user chose. Extra credits stay out, as everywhere.

## A run

1. `tick` looks every 20 seconds, when the computer wakes up, and when something happens in Milo mode. `look` says which times came due.
2. A time that Milo saw in time only waits its turn, until the end of the day. One that came while Milo was off goes by the rules "missed" and "several".
   For "ready by", the work begins earlier by the usual length of the last runs (45 minutes before the first one).
3. One routine works at a time, and not beside a project of Milo mode; the rule "busy" says who waits. A run that waits for the user's word, or that they paused, holds up
   only its own routine. When the next time of that routine comes and there is still no answer, the old run is given up and the new one begins.
4. The run gets a conversation of its own, which the sidebar does not show ("How it was made" opens it), and a folder `results/<day>_<time>`, without spaces, because small models forget to quote them. The copy for the user's own folder has a readable name.
5. The steps are fixed. Each must leave its file. A second model judges style and facts, unless the user wants only completeness checked.
6. `follow` turns what the engine says into what the user's rules want: ask, leave a part out, skip, go on with Codex or Claude.
7. The result is read from the folder, shown on the page and copied to the user's folder if they chose one. The next runs know the last 14 results.

What waits for the user is one list for all routines (`routines.asks`). At night (22:00 to 7:00) notifications wait until the morning, if the user wants that.

## Limits

- A PC that is off, or a closed Milo, cannot run anything. The page says so and offers to start Milo together with Windows, without a window
  (`startup` in `index.ts`). The uninstaller removes that entry.
- Milo closed in the middle of a run goes on with it at the next start, for a day.
- Private free models alone are few and small, and make more mistakes. In a trial on 2026-12-30 one of three answers was wrong; Codex helped by free models had all right.
- A phone hears of news late: see below.

## On the phone

- **The page is the computer's own** (`RoutinesPage`, shown by `phone/src/Routines.tsx`). `routinesAway` in `phone/desk.ts` takes the folders out and leaves their names; `view.away` tells the page to hide
  what needs the computer: choosing, opening and copying to folders, starting with Windows. Everything else works as there, also planning a new one. Removing one asks for the fingerprint if the user wants that for approvals.
- **News:** what the service tells Windows it also keeps (`routines.news`, the last 30), and a phone asks for it with `phone.news`. The user's rules hold there as well: notifications off, only questions, quiet at night.
  A result that came while Milo's window was in front is not told again. A question is told until it is answered, and its notification goes when that happened elsewhere.
- **While the app is closed** Android starts `WidgetJob.java` about every half hour, later when the phone sleeps. It opens `widgetPage.ts` without a window, which connects like the app, asks once and only reads.
  `tidings.ts` decides what is new, `MiloNews.java` shows it. Nothing passes through Google or anybody else. While Android still keeps the app running in the background, news come at once (`newsApp.ts`).
- **Plain words by default:** “Milo needs you”, “Your routine is done”. The names and texts come only if the user switches that on, because they can stand on a locked phone.
- **A silent computer:** `due` says when a result should be known. If the phone cannot reach the computer an hour after that, it says so once, until the computer answers again.
- *Not built:* news at once through Google's notification service. It needs a new part in the app and Google in between, who sees that something came and when. The owner has not decided about it.

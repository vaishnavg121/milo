# Routines

Work that Milo repeats at the times the user chose: news in the morning, practice questions from notes, a report every Friday. The user says what
they want, answers a few questions once, checks one page, tries it, and switches it on. This page says how it works and which rules hold.

**Built so far: version 1, version 2 (the phone, a.51), and version 3 (posts on LinkedIn and X, for a.53), which was tried with stand-ins only.** The plan has two more versions:
videos, and publishing videos. On 2026-12-31 the owner told us to finish all of it without waiting for them in between.

## The parts

| Part | Where |
| --- | --- |
| Times, missed times, when a "ready by" begins. Pure, without a clock of its own | `src/main/routines/schedule.ts` |
| What the model is asked while planning, what each run tells its agents, the questions about rules | `src/main/routines/planner.ts` |
| The routines themselves: planning, clock, runs, what waits for the user | `src/main/routines/service.ts` |
| Types, the rules with their choices, the limits | `src/shared/routines.ts` |
| Posts: counting and the rules of the services; signing in and posting; the drafts | `src/shared/posts.ts`, `src/main/posts/places.ts`, `src/main/posts/service.ts`, `components/Posts.tsx` |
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
- **A run never posts, sends or signs in.** That is true for every agent of Milo mode. It only leaves a text; Milo posts it by the user's rules (see "Posts").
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

## Skills

- The planning model names up to four kinds of work in general words (`findSkills`). When there are no more questions, `guides` looks for skills with all the checks of Milo mode (`auto.skillsFor`),
  and a model chooses which part gets which, at most two for a part. The plan can be read meanwhile; "Go on without" ends the search.
- The page shows each one with its reason, its checks, its whole text and a switch. The yes to the plan keeps exactly those files. Every run gets them; no run looks for anything.
- Before the yes, a change of the parts chooses again. After it, a part keeps its skills when its words change, and a model can neither add nor remove one. New ones for an approved routine are not looked for.
- A search or a choice that fails only means a routine without skills. Scripts are allowed at the computer only.

## Limits

- A PC that is off, or a closed Milo, cannot run anything. The page says so and offers to start Milo together with Windows, without a window
  (`startup` in `index.ts`). The uninstaller removes that entry.
- Milo closed in the middle of a run goes on with it at the next start, for a day.
- Private free models alone are few and small, and make more mistakes. In a trial on 2026-12-30 one of three answers was wrong; Codex helped by free models had all right.
- A phone hears of news late: see below.

## Posts

A step that writes for LinkedIn or X writes the plain text into `post-linkedin.txt` or `post-x.txt` of its run; `placesOf` reads from the steps where a routine posts, so there is no second setting. A `picture.jpg` beside it goes along.
When the run is done, `PostService.take` makes a draft of it. A trial makes none.

- **The rules:** `post` (after the yes, the user posts it, by itself half an hour after it could be seen), `unsaid` (keep it and remind once, post it after 3 hours, drop it after a day), `learn` (what the user
  changed in earlier posts goes along to the next run). Posting without a yes is never taken from a model's plan: Milo asks the user in its own words.
- **The official ways only** (checked on 2026-12-30): LinkedIn's "Share on LinkedIn" (`v2/ugcPosts`, `v2/assets`) and X's API v2 with OAuth 2 and PKCE. Never by steering a website. No replies, no messages, no other places.
- **The user's own app at each service** signs in, in the browser, and comes back to port 47831 on this computer. Client ID, secret and sign-in are kept with Windows' encryption (`credentials/posts`). No model, no phone
  and no log sees them. LinkedIn's sign-in lasts 60 days and is not renewed by itself; X's is renewed before a post.
- **Once.** `posting` is written down before a post goes out. A clear no makes it a draft again; no answer, a broken server or Milo closed in between makes it `unsure`, and then only the user (or, on X, a look at the last posts) decides.
- **Money:** X costs about 0.015 dollars a post and 0.20 with a link. `posts.money` is the most for a month, 0 at first, which means that Milo does not post there. It is counted before it is spent.
- **Without an app or money** the button opens X with the text filled in, or copies the text and opens LinkedIn.
- A text that is too long, may hold a key, or was written before never goes out by itself.
- **On the phone:** reading, changing, dropping and saying yes, which asks for the fingerprint if the user wants that for approvals. Since a.56 also signing in and the money, through the computer's settings on the phone (PHONE.md).
- **Not known:** whether LinkedIn takes `http://localhost` as the address to come back to (its page says HTTPS; other tools use localhost), and whether X takes `http://127.0.0.1`. No real post was made yet.
  LinkedIn wants people to look at AI-made posts first, and X wants the label "Automated" for accounts that post by themselves; the page says so when a rule goes against that.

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

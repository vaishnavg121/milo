# Milo redesign: how the interface behaves

The look is Material You: one seed colour gives every tone, shapes are round, motion is short. The
dinosaur is a character, not a decoration: he only ever shows what is really happening.

## Rules

- Only transform and opacity move. No animated colours, shadows or sizes, with two small exceptions: the knob of a switch,
  which squashes and stretches, and the highlight that glides from one choice to the next (`highlightGlide.ts`). Springs last 220 ms on
  controls, up to 640 ms for Milo's own walks. Reduced motion turns all of it off and shows the end state.
- Nothing ever delays typing, sending or stopping. A transition can be interrupted at any point and
  goes on from where it is.
- No gradients. Surfaces are one flat colour from the theme, which has one, two or three tones. A unit test looks for them.
- No made-up progress. A moving line means "at work", never a percentage.
- No scroll bar is drawn anywhere. Scrolling by wheel, touch, keyboard and "Jump to latest" stays.
- Every feature of the old interface stays reachable, by mouse, by keyboard and from Settings search.

## One light

`styles/moonlight.css` gives depth to what can be pressed or written in: buttons and cards are raised, fields,
switches and the mode switch are hollow, and a button is hollow while it is clicked or on. Rows, menus, tool bars
and text stay flat; keep it that way, the effect is meant to be quiet. Every part keeps its own surface colour, so
nothing has to be recognised by its shadow. The shades come from `resolveTheme(...).light`.
The depth is in the edges and in the shadow below, never in shading on the surface itself.

`--light-x` and `--light-y` say which way the shadows fall. They are fixed, except in Milo mode, where
`mascot/Landscape.tsx` sets them from the sun or moon, in steps of 0.2, because each change restyles the window.
The light always counts as coming from above: lit from below, a raised button would look pressed. In the landscape
the shadows lean away from the sun or moon, and rain has none.

## Milo mode: two layouts of one stage

**Milo works** (default): the landscape, every agent at work as a pixel robot with its own logo, Milo
hopping between them, his line in a speech bubble and the agent's answer above it.

**You talk**: the landscape dims, the conversation rises in the middle, and Milo hops beside the
message box. Where there is no room beside it he sits on its edge, and the conversation keeps that
much space free at its end.

**Positions** (the owner, twice: "positioning issue"): the card, the message box and Chat, Work and Milo stand in the
middle of the space that a panel leaves. The buttons that are always there (`milo-rail`, `AutoPanel.tsx`) are round at the
left edge and stretch to their name; in a low window they are one row below the card. A phone keeps them below its
card, with names. What Milo or an agent says gets shorter, or stays away, before it would touch a button or the card (`Speech`
in `MiloStage.tsx`). `tests/desktop/middle.spec.ts` measures all of it.

**At the side** (from 940 px of stage): "Happening now" lists who works, on which step, and what it
does in plain words (`src/shared/doing.ts`; the exact command opens on a click), then the scores of
the small tests, or the steps: one block for each, and what every waiting step waits for
(`src/shared/autoProgress.ts`; counted steps and measured times, nothing estimated), then what happened
just before. Narrower, the agents are a row above the stage.

**Where the project is.** There is no row of stages: work goes back and forth, and a marker that jumps
back from Test to Build looks wrong. The head says what goes on now (Building, Repairing, Polishing,
Testing) and why. "The way so far" (`WaySoFar.tsx`, `run.way`) lists what really happened, with the time
of each stretch. It only grows and never shows what is still to come. Work after a failed final test is
repairing, the look at the whole and what it changes is polishing; both have steps counted on their own.

What Milo says and does on the stage comes from the project's log and its live agents
(`src/renderer/src/mascot/story.ts`): a score, the choice of the primary agent, a step handed over, a
step judged. Without news he looks in on each agent in turn. The place changes with the work (camp,
drawing board, building site, paint, lab, finished house); the house has one floor for each step, and
the sun or moon moves on as the project gets further, never back. Rain means waiting for a limit, night means paused.
The landscape is drawn behind the whole window, with the user's own background as its sky.

| What happens | What the stage does |
| --- | --- |
| First character typed, a file added or a ready answer picked | Goes to "You talk". Focus alone does nothing. |
| Box emptied again | Back after a short wait, unless Milo waits for an answer. |
| Message sent | Stays. Milo thinks, then talks when the answer arrives. |
| Answer arrived, box empty, pointer not over the conversation | Milo walks back and work goes on in view. |
| Draft left in the box | Stays, however long. Drafts are saved as before. |
| Milo needs an answer (discussion, plan to approve, a question) | Stays in "You talk" until it is answered. |
| Escape in the box | Back at once. The draft is kept. |
| Conversation button | Opens "You talk" and holds it until pressed again. |
| Typing again during the way back | Turns round from where it is. |
| Work starts, ends or fails while you talk | The list at the side changes; the stage itself does not move. |
| Sending fails | The text returns to the box, the error shows, the stage stays. |
| Paused, stopped, waiting for a limit, no agent | Milo sleeps or waves and says why. The buttons for it are there. |
| Finished | Milo cheers once. The page can be opened; feedback goes in the box. |
| No agents at work | No robots. Milo names the step he checks, or for which he chooses an agent. |
| More agents than fit, or a narrow or low window | Robots stand closer, then only those that fit; the list names all of them. In a low window the landscape goes and the conversation stays. |
| Window hidden | Nothing is drawn. |
| Another conversation opened | Starts in the layout that conversation needs, without a transition. |
| Screen reader | The canvas is hidden from it. Milo's line is a live region, cards are articles. |

## Milo's moves

`mascot/reactions.ts` holds, for everything that happens (typing, deleting, asking, sending, an answer,
a failure, a nap and so on), several acts: a move with or without an outfit. They come from a shuffled
bag, so every act comes up before one repeats, and never the same one twice in a row.

## Controls and news

Everything one can do about a running project is in the "Controls" panel, in words; the agents' cards
offer the same. The questions before a start are also small buttons under the start box.

News of a project that is not on the screen stands in the sidebar above its lower buttons and takes
its own room there. The project on the screen has no popups: Milo and the side column tell its news.

Side Chat stands beside the chat while both have room, otherwise below it, and folds to a pill. It folds
by itself when Tools need the width, and comes back when they close.

## Agents at work

One row under the header in every mode. Each pill has a fixed size, the agent's own logo, its name
and what it does. Hovering or focusing it opens the details and actions over the page, so nothing
moves. Without anyone at work the row is not there.

## Settings and Agents

A short list first; a row opens its own page with a way back. Search, links from other places and
"Back to conversation" open the right page directly. Options before a project starts are asked by
Milo in a pop-up, with the last answers already chosen.

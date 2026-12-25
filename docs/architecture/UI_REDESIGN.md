# Milo redesign: how the interface behaves

The look is Material You: one seed colour gives every tone, shapes are round, motion is short. The
dinosaur is a character, not a decoration: he only ever shows what is really happening.

## Rules

- Only transform and opacity move. No animated colours, shadows or sizes. Springs last 220 ms on
  controls, up to 640 ms for Milo's own walks. Reduced motion turns all of it off and shows the end state.
- Nothing ever delays typing, sending or stopping. A transition can be interrupted at any point and
  goes on from where it is.
- No made-up progress. A moving line means "at work", never a percentage.
- No scroll bar is drawn anywhere. Scrolling by wheel, touch, keyboard and "Jump to latest" stays.
- Every feature of the old interface stays reachable, by mouse, by keyboard and from Settings search.

## Milo mode: two layouts of one stage

**Milo works** (default): the landscape, job cards spread out, cards travelling on dotted paths,
Milo on the ground at the current stage, his line in a speech bubble.

**You talk**: job cards gather in a small row at the top, the landscape dims, the conversation rises
in the middle, and Milo hops onto the message box.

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
| Work starts, ends or fails while you talk | The small cards change; the stage itself does not move. |
| Sending fails | The text returns to the box, the error shows, the stage stays. |
| Paused, stopped, waiting for a limit, no agent | Milo sleeps or waves and says why. The buttons for it are there. |
| Finished | Milo cheers once. The page can be opened; feedback goes in the box. |
| No agents at work | No cards and no paths. Milo checks, plans or waits, as the project does. |
| More agents than fit, or a narrow or low window | Cards stand in one row that scrolls sideways; below that size the landscape goes and the plain cards stay. |
| Window hidden | Nothing is drawn. |
| Another conversation opened | Starts in the layout that conversation needs, without a transition. |
| Screen reader | The canvas is hidden from it. Milo's line is a live region, cards are articles. |

## Milo's moves

| Move | When |
| --- | --- |
| typing | You type |
| think | An agent is asked and nothing came yet |
| run | An answer comes in |
| yay | A turn or project finished, once |
| ask | Something needs you: approval, sign-in, question |
| talk | Discussing |
| plan, deliver, build, test | The stage of the project |
| sleep | Paused, or nothing for a while |
| idle | Otherwise |

## Agents at work

One row under the header in every mode. Each pill has a fixed size, the agent's own logo, its name
and what it does. Hovering or focusing it opens the details and actions over the page, so nothing
moves. Without anyone at work the row is not there.

## Settings and Agents

A short list first; a row opens its own page with a way back. Search, links from other places and
"Back to conversation" open the right page directly. Options before a project starts are asked by
Milo in a pop-up, with the last answers already chosen.

# Rich answers

The owner's wish: answers as in the apps of ChatGPT and Claude, with graphs, examples whose values can be changed, and quizzes at the end, made by every model on its own.

## How it works

A model fills in data and Milo draws. An answer may hold three kinds of fenced blocks, each with one JSON object (`src/shared/rich.ts`):

- `milo-chart`: a line, bars or points, up to six series.
- `milo-example`: up to eight values to change, results with formulas, and lines that follow.
- `milo-quiz`: choices or numbers to work out, with the reason after each answer and a result at the end.

**Nothing that a model writes is run.** Formulas go through a small calculator that knows numbers, a list of functions, `if` and `sum`, and stops after 200,000 steps. Texts are shown as Markdown like the rest of the answer. So no change to the content security policy was needed.

Small slips (a comma too many, a line break inside a text) are overlooked. What cannot be drawn is said in one line, with what the model wrote below it. A block that is still being written shows “Here comes …”.

## Who is told

`withRich` adds `RICH_NOTE` to the first message that an agent gets in a conversation, and again after its own session was summarised, started anew or took over. Agents that build a step in Milo mode or in a team are not told: their reports go to other agents.

## Look

The colours of the lines pass the tests for colour blindness on Milo's dark, black and light surfaces. A graph is read with the pointer, a finger or the arrow keys, and its numbers can be shown as a table.

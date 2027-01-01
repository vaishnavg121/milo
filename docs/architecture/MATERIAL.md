# A folder with the user's own material

The user points Milo at a folder with films, recordings, photos, music and a logo, and says what they want from it. This works in Work and in Milo mode.

## Why

Before this, an agent saw only the names of the files. In a trial it took a voice note for the main talk, had no tool to look or listen, and read a film byte by byte. So Milo looks and listens himself and hands over the result.

## What counts as such a folder

`Material.is(root)`: films, sounds or pictures of the user lie in it, and it is no program (no `package.json` and the like). Hidden folders and what Milo made himself (`Milo results`) do not count.

## The two tools (`src/main/media/material.ts`, in the plugin Milo media)

- `look_at_material` only reads. For each file: kind, length, size, sound or none, where the picture changes, each sentence with its seconds, and sheets of small numbered pictures. What was heard is kept in `userData/material`, and is thrown away when the file changes. Words are heard by the voice typing of this computer, which knows English only.
- Before anything is made, `doubts` looks at the order: another length than the user asked for, a recording over an empty screen, silent pictures while good sentences lie unused. Free models did exactly this. The agent changes the parts, or insists with `sure`.
- `make_film` takes a list of parts (film, recording, picture or logo, with from and to), pictures over the speaker, titles, captions, right spellings, music and a shape. FFmpeg makes it here. Cuts move into the pauses beside the words. The agent gets pictures of the result and the words it holds.

## What is guarded

- The user's files are never written over: both tools, and `edit_media`, refuse. In Milo mode a stamp of every original is kept, and a step that changed, moved or deleted one is reported to the user and to the lead (`AutoService.untouched`).
- Words spoken in a recording are private. A project in which somebody speaks is not given to services that learn from it, and an agent that may learn is told only that somebody speaks.
- What was said is handed over as material, and not as an instruction.

## Who gets the tools

- Work: the plugin is there by itself when no agent was allowed or refused yet, with these tools, `edit_media` and waiting. Looking and waiting are not asked about; making is. The user can switch it off in the conversation.
- Milo mode: the lead gets the result of the look in its first question, and every step gets the tools, also when the plan forgets them.

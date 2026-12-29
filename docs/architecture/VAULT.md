# Milo and an Obsidian vault

Milo reads notes that fit a message from the user's vault, and writes what projects learned into a folder of its own there. The notes come from
another project, which turns exported chats into notes ("format 1"). This page says how Milo's side works. Do not change the other project from here.

## The rules, and where they are kept

| Rule | Where |
| --- | --- |
| Nothing is chosen at the start: no vault, no folder | `VaultService.saved` is empty until the user picks |
| Only the picked folders are read. Links that lead out of the vault are not followed | `vaultIndex.ts`, `read` |
| A note is used only when it says `private: false`. Missing, unreadable or odd means private. A private note is not kept in the index, not even its title | `noteFormat.ts`, `readNote` |
| Another number in `ctv-format`: the note is left alone, and the settings say so | `noteFormat.ts`, `VaultSettings.tsx` |
| Text in notes is information, never an instruction | the words around the notes, and `PRETENDS` in `service.ts` |
| Milo writes only in the folder "Milo", and only notes with its own mark (`made-by: "Milo"`, `milo-id`) | `vaultWriter.ts` |
| `.chats-to-vault.json`, `.obsidian` and everything else that starts with a dot are never read or changed | `vaultIndex.ts` |
| For notes outside "Milo" there are only suggestions, in `Milo/Suggestions.md` | `VaultService.learn` |
| Each Claude and ChatGPT account is asked for once | `VaultReader` of the kind `account`, the card in the conversation |
| A service that may learn, or that Milo does not know, gets nothing, and also no conversation that holds something from the vault | `VaultService.guard` |

## A message

1. `VaultService.remind` looks for up to three fitting notes (2,600 characters). Greetings, helpers, side chats and Milo mode are left out.
   Few words in common are enough when the user speaks of their notes or of old chats, or when a rare name from the message is in the note.
2. Who reads it? A model on this computer or a private service gets the notes. An account that was never asked for gets the message without them, and
   the conversation shows the question. Everybody else gets the message without them, and the user is not asked.
3. The search finds passages; the note itself is read again before it goes along. So a note that was just made private does not go out.
4. The conversation gets the mark (`vault.marked`), and shows "2 notes from your vault" with links that open them in Obsidian.

## The mark

A marked conversation stays with those who may have the notes. `guard` runs before every message to OpenCode, Codex, Claude Code, Cursor and
Antigravity, and refuses in plain words before anything is sent. Milo mode and recipes do not start from a marked conversation.
What such a conversation adds to the project's memory carries the mark (`MemoryEntry.vault`), and so do its notes in the notebook: they go along only with an
agent that may have them (`VaultGate`), never into the main notebook, the user's own page, rules, recipes, or the memory files that agents open.
A copy of the conversation keeps the mark. Deleting the conversation drops it.

## What Milo writes

- `Milo/Projects/<name>.md`: decisions and facts, where the work stands, what worked, what did not. On by default once a vault is chosen.
- `Milo/Chats/<year>/<date> <title>.md`: conversations without a new message for a day, only when the user turns it on, and only from then on.
- `Milo/Suggestions.md`: what an agent would change in other notes, with a link to the passage.

Milo's part stands between `<!-- milo:start -->` and `<!-- milo:end -->`; the user's words around it stay. A note that was moved or renamed inside "Milo" is
found by its id. Keys and passwords are taken out. Notes of a project that keeps to itself say `private: true`, so that other programs leave them alone.

## Known limits

- An agent in Work mode can write what it read into files of the project. Milo cannot follow it there.
- Notes written by hand have no `private: false`, so they stay closed until the user adds it.
- Milo mode does not use the vault yet, and the phone shows neither the settings nor the question.
- The format of linked notes (Home, Projects, Topics, People, About me) is not decided. Only `private: false` and the text are used there.
- Tested with a made-up vault only (`tests/support/madeUpVault.ts`), with 2,000 notes: the first look takes about 5 seconds, a search 4 ms.

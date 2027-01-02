# Milo and an Obsidian vault

Milo reads notes that fit a message from the user's vault, and writes what projects learned into a folder of its own there. The notes come from
another project, which turns exported chats into notes ("format 1"). This page says how Milo's side works. Do not change the other project from here.

The page “Second brain” shows the same notes to the user alone, with a map of its own: [BRAIN.md](BRAIN.md).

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

- `Milo/Diary/<year>/<date>.md`, `Milo/Things I learned/<subject>.md`, and the story on a project's page: the diary, only when the user turns it on.

Nothing on the page shows which part is Milo's. The property `milo-text: "LINES-HASH"` says it: Milo's part is the first LINES lines after the properties
(blank lines before them don't count), and HASH is the first 20 hex digits of the SHA-256 of those lines, joined with a line break. The import of old chats uses the same.

- The hash fits: the lines are Milo's, and everything below is the user's.
- It doesn't fit, but Milo knows what it wrote last: the lines that somebody added move below Milo's part, and ticks stay ticked.
- Milo has never written the page (a page of the import): every line stays where it is, and Milo only adds its new words.
- No property, or more lines than there are: everything is the user's. Comments from before a.69 (`milo:start`, `milo:end`) are still understood once.

Before Milo changes a page that holds more than its own words, a copy goes to `vault-copies` beside Milo's data. The page is read again just before it is written. A note that was moved or renamed inside "Milo" is
found by its id. Keys and passwords are taken out. Notes of a project that keeps to itself say `private: true`, so that other programs leave them alone.

## The diary

`Diary` (`diary.ts`), for days from the one on which it was switched on. The time is 23:30 unless the user picks another. A night that Milo missed is made up for at the next start.

1. Every conversation is copied word for word (`VaultWriter.chat`). No model takes part, so no limit can lose a day.
2. Each conversation of the day is cut into pieces of 12,000 characters, and free models fill in a form about each: headings, paragraphs, boxes, and the
   messages that each rests on. Then the pages about subjects and projects.
3. `notes.mjs` draws the pages from the forms and checks them: numbers and details from the chat, first person, deeds that the user really did, addresses.
   A form with a fault goes back to a model with the fault named. So the look never depends on the model.
   Passages of 20 copied words go back too: some small models copy the chat and put Claude's words into the user's mouth.
   Small slips are repaired without asking again: a paragraph given as bare words, names of messages in the text, a guessed “he” becomes “they” where the chat never says so, and brackets that changed places are put right. A summary that calls something delivered or released that no message speaks of is refused.
4. When no model has room, the day is kept as waiting with a time, and goes on where it stopped (`diary.day/<date>`). After three vain tries only the copy stays, and the page says so.

**Who may read:** the owner's decision of 2026-12-31 is "only services that don't learn from chats, plus the model on this computer": `neverLearns` in
`shared/workModels.ts`, stricter than `private`, with the pages it rests on. `picker: 'milo'` keeps the text from Jev. Keys and passwords are taken out before.

**What the user adds stays** (`handmade`, `put`): ticks stay ticked; lines written inside Milo's part move below it under "What I had added above"; "My notes" is never touched; a page
that was moved inside "Milo" is found again, and links follow it. Milo leaves a page alone when it has nothing new to say.

`notes.mjs` is the same file that the import of old chats uses, with `mend` and `they` for small slips. Change it only together with that. *Tried on 1 January 2027* in Milo's window with real free models and a made-up vault: a day of 11 messages, a project page and three subject pages in about five minutes. *Not tried:* a real vault.

**Models compared** (1 January 2027, two made-up chats, about 200 seconds each, one model at a time):

| Model | Pages in the time | How good |
| --- | --- | --- |
| Groq qwen3.8-27b | the first day | the best: deep, right, clear about who said what, 1 of 2 answers sent back |
| Groq and Cloudflare gpt-oss-120b | the first day | good and right, half of the answers sent back for small slips |
| Cloudflare gemma-4-26b | the first day | right but short; names of messages in the text, now taken out |
| Cloudflare glm-4.7-flash | the first day | copied the chat word for word; now sent back |
| Groq gpt-oss-20b | the second day and one subject | gave up on the technical chat: details missing and invented times |
| Cloudflare qwen3.8-27b | none | no answer in the time |

## Known limits

- An agent in Work mode can write what it read into files of the project. Milo cannot follow it there.
- Notes written by hand have no `private: false`, so they stay closed until the user adds it.
- Milo mode does not use the vault yet, and the phone shows neither the settings nor the question.
- The format of linked notes (Home, Projects, Topics, People, About me) is not decided. Only `private: false` and the text are used there.
- Tested with a made-up vault only (`tests/support/madeUpVault.ts`), with 2,000 notes: the first look takes about 5 seconds, a search 4 ms.

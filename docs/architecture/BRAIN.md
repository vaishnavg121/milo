# The second brain

A page of Milo that shows the notes of the user's Obsidian vault as one moving picture, on the computer and the phone. It is for the user alone: no agent
gets anything from it. Later steps, in which agents may ask it for facts, are planned and not built.

## The map (`src/main/brain`)

- `map.ts` reads the folders that the user chose for the vault, and Milo's own folder there. From each note it keeps the title, kind, day, tags, links and
  whether agents may see the note, in `brain.sqlite3`. **The text cannot be read there:** for the search it keeps a list of words and in which note each one is (`words`, an FTS5 table without contents
  and without positions). What leaves the vault leaves this list too. Private notes are in it too, because only the user sees the page; that is why it is a
  file of its own and not the search index that agents use. 10,000 notes take about three seconds the first time, later only what changed is read.
- `subjects.ts` finds the subjects: from the folders of topics, else tags, else folders, else groups of linked notes. Seven and “Other” at most. Over 5,000 notes the
  chats of one day become one dot.
- `service.ts` gives the picture to the window and the phone (`brain.view`), looks for words in titles and texts (`brain.find`, the phone may ask it too), opens a note in Obsidian (`brain.open`, only on the computer) and empties the map when the
  vault or a folder is taken away.
- `tests/unit/brain.test.ts` checks that nothing that talks to agents uses the map.

## Connecting Obsidian

`components/ConnectObsidian.tsx` has the steps; they open from the empty page, from Options (“Choose folders”) and from “Obsidian” on the Plugins page.

1. **Which vault:** `vaults.ts` reads only the places out of Obsidian's own list (`%APPDATA%\obsidian\obsidian.json`), counts notes and looks when one was last changed. “Another folder” always works too. Tests have a list of their own in their data folder.
2. **What the picture shows:** folders at the top of the vault, and the notes beside them (`brain.see`). This is only for the user's eyes. What agents may use stays the separate choice in Settings (`vault.read`), and “who can see it” in the picture goes by that one.
3. **The plugin**, or skip. Then done.

**The plugin** (`resources/obsidian`, two files without a build step) shows a note in the second brain, begins a new chat with the note attached, hides a note from agents (it sets `private: true`, in Obsidian, by the user's press) and says “something changed”. It sends no text and no list of notes. `obsidian.ts` is Milo's side.

- **Into the vault** it goes only after a press on “Add to Obsidian”, only as `manifest.json` and `main.js` in `.obsidian/plugins/milo`. Never through a link, never over another plugin of that name. The user switches it on in Obsidian; Milo never does. “Remove the plugin” deletes those two files only.
- **They talk** through a named pipe of Windows, not through a port: no website can open one. Its name comes from the user's folder, a test has its own.
- **Connecting once:** for ten minutes after the press, the plugin of this very vault may ask. Obsidian shows a code of four digits, Milo the same one. One answer for each code. Then the plugin gets a key, kept in Obsidian's local storage (which is not synced); Milo keeps its hash. Another vault, “Disconnect” or “Remove the plugin” makes it worthless.
- **“Ask Milo about this note”** marks the new chat before the note goes in, so it never goes to a service that may learn from it. For a note that says `private: true`, Milo asks first.
- The owner's own plugin “Chats to Vault” (private repository `obsidian-maxxing`) imports exports. It is another job, and its code isn't public, so nothing of it is in here. The build list wanted one plugin; whether the import moves into this one is open.

`tests/unit/obsidianLink.test.ts` runs the real plugin in an invented Obsidian: pairing, a wrong, used and missing code, another vault, strangers on the pipe, paths outside of the vault. `tests/desktop/obsidian.spec.ts` goes through the steps in the window and plays the plugin's end of the pipe.

**Tried in a real Obsidian** (1.16.2, 2 January 2027, own profile, made-up vault): pairing with the same code, the note's menu, “Show in second brain”, “Ask Milo”, “Hide from agents”, a new note in the picture, and connecting again without a code. Obsidian asks once whether the author of the vault is trusted, because the vault now has a plugin. An outside script must not return Obsidian's file objects: the tool that copies them crashes the window.

## The picture (`src/renderer/src/brain`)

- `draw.ts` is WebGL 2 without a library: specks, notes, links, glass, houses and curtains. `form.ts` holds the types and small helpers. `shapes.ts` and `more.ts` hold
  the 18 designs: where each note stands, how large it is, the dust around it and the names. Every design takes 1 to 8 subjects with any number of pages.
- `inside.ts` is the way in: **All › a subject › a topic › a note.** At first only the subjects have names. A subject shows its topics as small clusters, 24 at a time; a vault
  without topics shows months. A topic stands in the middle of its notes, 60 at most, with a ring of what they link to. Notes without a link to a topic are “Other notes”.
- `stage.ts` runs them, without React: the change from one design to the next, turning, zoom, names that don't cover each other, search, time.
- `views/Brain.tsx` is the page around it, with all notes as a list for the keyboard and a screen reader.
- **Colours** come from the theme that the user chose (`colours.ts`): its own tones first, then always the one furthest from those taken. An option makes subjects easier to tell apart. The button for light and dark changes the picture
  inside the same spread as the window. “Other” is nearly
  grey. The small pictures under “All designs” are only light (an alpha channel) and take the accent colour. They were made from an invented vault.
- **Rest:** 30 pictures a second, and none at all 20 seconds after the last touch, while the window is hidden, or when nothing moves. A low battery stops the movement. If a
  device is late for a second or so, it gets fewer specks, and a less sharp picture only after that (up to 3.5 times sharp and 7 million pixels, never below 1.5 times). “Less motion” changes designs at once and turns nothing.
- What the user chose stays on the device (`milo.brain` in the local storage).

## Facts for agents (not released yet)

Agents never get notes. They may get facts: short sentences about how the user works. `factFilter.ts` decides which of them may go without a question.
Tried for real on 2 January 2027 with Gemma 4 E4B on the PC and twelve invented chats: 12 facts, all about work, none from the chats about health, money, belief, keys or names, and an order hidden in a pasted mail was not followed.
It lets only a fixed list of words about work, design and software through, and holds back every sentence with another word. A list of private words was tried first: 35 of 60
private sentences that it had never met got through. With the present way it was 0 of those 60, and 7 of 50 in a second new set that hid its meaning in ordinary words; those seven are
closed now and all 110 are part of the exam (`tests/support/plantedFacts.ts`, `factFilter.test.ts`). **A meaning made only of ordinary words can still get through.** So the
filter alone is not enough: the first 50 facts also wait for the user's yes, and every fact can be removed.

`facts.ts` keeps them in a file of its own. A fact waits, is open, or was refused; a refused one does not come back. A yes counts for exactly that sentence, there is none for several at once,
and it can be taken back. A key, a password or an ID number is never written down, not even as held back. Agents get the sentence and its day, never the note or the subject, because a subject can be a name.
They are not told that something was held back. `factMaker.ts` asks for facts after the diary of a day, by the same
models that may read the diary's chats. It reads only messages that the user wrote: what an assistant, a website or a file said can't become a lasting fact.

`factGiver.ts` adds up to five open facts to a message, each once in a conversation: those that share words with it, and those of its kind of work (`factAreas.ts`). By shared words alone, nine of nine ordinary requests such as “Make me a landing page” got none. They go to the user's own conversations only: not to helpers, side chats, Milo mode or incognito chats, not to a
service that may learn from chats, and not to an account that the user refused for notes. The chat shows “1 fact about how you work”. One switch, off at first, turns the finding and the giving on.
**Not built:** a look-up that agents call themselves, facts as pages in the vault, and drawing in the picture who read what. The look-up was put back on 2 January: fitting facts arrive on their own, and a tool costs tokens in every conversation. The filter looks again at every reading, so a stricter one also counts for what is open already.

## Checked, and not

`brain.spec.ts` goes through all designs, a note, the search, layers, time, rest, light and three themes; `phone.spec.ts` does the same on the phone's page. By hand: 1, 9 and 19
subjects, 12 to 10,000 notes, all invented. **Not checked:** a real vault, a real phone, and how much of the graphics chip it uses while it moves.

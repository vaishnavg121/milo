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

## Checked, and not

`brain.spec.ts` goes through all designs, a note, the search, layers, time, rest, light and three themes; `phone.spec.ts` does the same on the phone's page. By hand: 1, 9 and 19
subjects, 12 to 10,000 notes, all invented. **Not checked:** a real vault, a real phone, and how much of the graphics chip it uses while it moves.

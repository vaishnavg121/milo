# Videos

Milo makes short videos (20 to 90 seconds) that explain or show something: moving letters, drawings, charts and the
user's own pictures, with a voice, captions, music and small sounds. Everything but the writing happens on the user's computer.

## The steps

| Step | Who | The user |
| --- | --- | --- |
| Script: scenes with `say` (word for word) and `show` | a model, through `auto.think` | reads and changes it, then says yes |
| Voice (with directions for each scene, if it is one that acts: VOICE_MOODS.md), and the moment of each word | `media.say` or `media.actor`, then `voice.times` listens to it | |
| One HTML page for each scene, the first one with `look.css` for all | a model | |
| Measuring: words cut off, under the captions, too small, on top of each other, an empty or a still picture, an upright one that is bare below the captions | Milo (`measure.ts`), up to two repairs by a model | |
| The look at a scene: three moments in one picture go to a model that sees (`seeRequest`). Under 8 points it is drawn again with what was wrong, at most twice, and the better drawing stays | a model | sees one picture of each scene, then says yes |
| Film and joining | Milo (`film.ts`, FFmpeg) | watches it, changes one scene or all in their own words |

The first scene is drawn alone, because it decides the look. Then up to three are drawn at once, each in a conversation of its own (`lanes`), while one hidden window at a time measures them. A scene that fails beside others is tried again alone: OpenCode, and so the free models, answers only one conversation in a folder at a time.

What is done is not done again: a voice is kept by its words, a filmed scene by its page, look, length and captions.
So a change to one scene films one scene.

## What makes the pictures better

- **The kind** (`guides.ts`): explains, product, numbers, story. The model that writes decides it, unless the user chose.
  Each kind has its own short rules for words and for pictures. Milo's own words, kept short because free models follow a list better than a book.
- **Skills**, the way Auto mode takes them: the script names the kinds of work, Milo searches with those general words only,
  checks what it finds, a model chooses, and the user sees each one beside the script with a switch and its text. Their yes to the script is the yes to
  the skills that are on. A drawing gets at most 7,000 characters of each. Scripts of a skill never run: the models that draw have no tools.
- **Facts** (`facts.ts`): before the script a model names up to three articles of the English Wikipedia and general words for the right paragraph.
  Milo reads them itself, so every model gets facts, also one without a web search. The script takes numbers and names from there, and the page shows
  which articles were read (`Video.facts`). What carries too much of the user's text is not sent, and orders in an article are left out. Without an answer the script is written all the same.
- **Arrangements for free models** (`layouts.ts`): drawing a whole page by hand took a free model four to six minutes for a scene, and the result was poor.
  With free models only, the model now chooses one of eight arrangements (a place, scales, dots, a change to scale, a number, bars, steps, words) and fills
  it in with things, words and the spoken word at which each arrives. Milo draws it, in one of six palettes, so nothing stands in a wrong place.
  A second scene in the same place is refused once, and then drawn from the other side and nearer (`again`). Scenes are arranged one after another, so that each knows the others.
  The choice is kept (`kept[id].plan`), and a wish or a weak look changes it. Other models draw freely as before, and so does a video whose
  look.css was written by a model (`paletteOf` is null). What no arrangement can show, free models cannot show either: the user hears nothing of that yet.
- **Ready-made movements** (`effects.ts`, classes `fx-…` in `base.css`) and **the way one scene becomes the next** (`turn`): the last
  picture of the scene before lies over the new one and leaves in half a second. No length changes, so voice and captions stay in step.
  The ideas are those of HyperFrames; none of its code is used, because its blocks need a library, some need an account, and its program reports its use.
- **Drawings of things** (`drawings.ts`, `resources/drawings.json`): 1,102 flat ones from Microsoft's Fluent Emoji (MIT, licence beside them),
  made by `scripts/make-drawings.mjs`. Milo looks for names that fit the words of a scene, lays up to 16 into `parts/art`, and the model puts
  them in place. Free models cannot draw a fish that anybody recognizes, but they can place one.
- **Answers in blocks of code** (`drawnBlocks`): long HTML inside JSON broke on quotes, and each broken answer cost a free model four minutes.
- **Models:** `auto.think` picks them, free ones by default. For the look only models that see pictures count. When none is free, the
  drawings stay as measured, and Milo says so. When every free limit is used up, the video waits and goes on by itself (six hours at most, two and a half for a look, and after a vain one nobody is asked again for this drawing round).
- A scene that was drawn but not looked at (`points: null`) is looked at when the user goes on.

## How a page becomes a film

`stage.ts` opens the page in a window that is never shown, in a session in memory that reaches nothing outside of the
video's `parts` folder. Before the page's own scripts run, Milo replaces the clock, `requestAnimationFrame` and chance.
For each picture it sets the time (`window.draw(seconds)` and every CSS animation), waits until it is painted, and gives the
raw picture to FFmpeg. So a slow computer makes the same film as a fast one. About one second of work for one second of film.

Captions are laid over the page by Milo in a closed shadow root. On an upright video the lower third stays free, because
the apps put their buttons there.

Music and small sounds are worked out in `tune.ts`: no model, no download, nobody else's rights. FFmpeg puts the voice
above the music and brings the whole to -15 LUFS.

## Where things are

`src/shared/videos.ts` types and operations · `src/main/video/service.ts` the steps and what is kept · `maker.ts` what models
are asked · `stage.ts`, `film.ts`, `joinArgs.ts`, `shape.ts` filming · `measure.ts`, `look.ts` the checks · `words.ts` word times,
captions, `.srt` · `tune.ts` music and sounds · `src/main/servedPart.ts` films and pictures for Milo's window ·
`views/Videos.tsx` the page. Each video has a folder in `Documents\Milo Videos` with the film, `cover.jpg`, the captions,
`description.txt`, and `parts`.

## Traps

- The window for filming is hung if the debugger is attached before `about:blank` is loaded, and Windows clamps a new
  window to the screen: `setContentSize` afterwards.
- The first picture after loading can stand a few pixels beside its place. `ready()` sets the time twice.
- Without the speech model a video has captions and music and nobody speaks. Without the model for voice typing the moments
  of the words are worked out from their length.

- A model once painted its own captions on a canvas, where the check for text sees nothing, and Milo's stood on top.
  `measure.ts` now looks for a painted strip there, and the prompt says that Milo writes the captions.

## On the phone

The same page. Films come in parts of 1 MB (`videos.file`), pictures from the phone go in with `videos.addPicture`, and
“Save on this phone” puts the film into Downloads.

## Not there yet

Both shapes from one script, the user's own colours and logo kept for every video, a routine that makes videos,
other languages than English, publishing.

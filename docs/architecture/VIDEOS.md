# Videos

Milo makes short videos (20 to 90 seconds) that explain or show something: moving letters, drawings, charts and the
user's own pictures, with a voice, captions, music and small sounds. Everything but the writing happens on the user's computer.

## Voices of ElevenLabs

A choice beside Milo's own free voices, which stay the standard. The user pastes a key of their own in Settings > AI & Agents (`media.eleven`, kept encrypted, never given to agents).
`eleven.ts` asks for the voices, the credits that are left, and the sound with the moment of each letter, so nothing has to listen to it. Rules:

- Only the user picks such a voice (`isPaid`), for each video anew. A model that changes a video cannot, and a new video starts with a free voice.
- Before the scenes are drawn or filmed, the page says what the words cost (`unspoken`, one credit for each letter) and how many credits are left. With too few, nothing is sent.
- A scene is spoken again only when its words or the voice change.
- The words go to ElevenLabs. On its free plan the film is not for business and has to name elevenlabs.io; the page says so.
- Their MCP server signs in only programs that ElevenLabs can look up online, and hands back links that end after two hours. So Milo uses the plain interface (checked 2027-01-02).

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
  With free models only, the model now chooses one of ten arrangements (a place, scales, dots, a change to scale, a number, bars, steps, two things side by side, a cycle, words) and fills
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

## Real 3D

**Blender (a.60).** `Video.blender` is offered as “3D by Blender” where `findBlender` finds version 4.2 or newer (Program Files, `%USERPROFILE%\Blender`, Steam). Stills are still drawn by the page. When the
film is made, `drawnByBlender` asks the page for the same scene as numbers (`window.solidParts` in `kit.js`: bodies, materials, places, camera) for each picture, `resources/blender/render.py` draws them with Eevee,
and the page shows those pictures in place of its own, so words and captions stay as they are. About 0.4 seconds a picture on an RTX 4060; a whole film of 31 seconds took 7 minutes 43. When Blender fails, the page draws the rest and
the video says so. The script uses Blender's Python interface, so it is GPL and stays a program of its own; Blender does not come with Milo. *Missing against the page:* stars at night and the soft glow.

`Video.style` is `flat` or `solid` (“3D”, the default for a new video). In 3D the same arrangements of `layouts.ts` are used, but the page loads
`resources/solid.js`, and `src/scene3d/kit.js` (three.js, MIT, bundled by `scripts/make-solid.mjs`) builds the picture: soft light with shadows, glass, water,
mirrored floors, letters as bodies (`letters.json`, made by `scripts/make-letters.py`), and a camera that moves a little. Every drawing gets a thickness from its own SVG; fish, ice and a few more are
real bodies. The plane where things stand lies exactly on the pixels of the picture, so labels and captions stay where the flat page puts them, and all checks work as before.

- It is drawn by the graphics of the computer itself, 45 to 95 ms for each picture on an Intel UHD. Without WebGL the video is made flat, and Milo says so.
- The picture depends only on the second, as everywhere: no chance, no clock.
- A sun or a moon that is told about replaces the one in the background (`bare`).
- Other models than free ones use the arrangements too when 3D is chosen.

## Anime

`Video.style` `anime` is the 3D of above with people. `isDeep` (`src/shared/videos.ts`) says whether a style is drawn in 3D; Blender stays with `solid`, because it would lose how the people are painted.

- Five people in `resources/people/*.vrm`, by VRoid, free to use, change and pass on (see `LICENSE.txt` there). `scripts/make-people.mjs` makes them from the originals of 14 to 19 MB: about 4 MB each, 1.2 MB in the installer.
- `src/scene3d/people.js` (with @pixiv/three-vrm, MIT) moves them by the second alone: breathing, blinking, the head, the arms (`ARM`), the face (`FACE`), the mouth. Only hair and cloth need the pictures before; seen out of order they settle first. They reckon in metres, so the person is moved before it gets its size.
- The arrangement `people` of `layouts.ts` has one or two of them and a thing. Only the first one speaks, because there is one voice. The mouth moves with the moments of the words, not with the sounds themselves.
- Scenes do not look alike: each time a person comes back they stand on the other side and nearer or farther, and with every sentence the hands do something else (`speaking`). Beside a thing the hand at the edge stays near the body, or it would leave the picture.
- Free models forget the person easily, so Milo asks again, twice at most (`needsPeople`, `wrongPeople`).
- A page on the disk may load scripts but no other files, so each person lies beside it as `people-<name>.js`.
- Another style later: a scene with people is marked to be drawn again, the others are kept.

## Painted anime

The owner's wish of 2 January 2027: films like Your Name or Demon Slayer, with their own people. Code alone does not draw that, so a model for pictures paints each shot and Milo moves it (`paint.ts`, `painted.ts`).

1. **The people.** Before the first scene a model chooses the manner (`MANNERS`: feature, tender, thriller, battle), the place, and a description of each person. The same words go into every picture (`promptOf`), which is what keeps a person the same. No name of an existing work, figure or artist may be in it.
2. **The shots.** For each scene a model writes shots, at least one for 3.6 seconds (`fewest`) and six at most: the view (`VIEWS`: from a thing or a face to a wide shot; each says which words about the person the picture gets, and no view twice in a row), what the picture shows, the camera, the weather, and for fights `dash`, `slash` or `impact`. A shot may begin at a word of the voice (`times`).
3. **The pictures.** `MediaService.paint`: Anima Turbo on this computer, else a connected service, else Z-Image-Turbo. They lie in `parts/painted` under the hash of their words, so nothing is painted twice. Asking for a scene again paints new ones.
4. **The look at them.** A model that sees pictures says whether something is broken (then it is painted again, twice at most) and where hair, cloth, sky, water and lights are. Without one (free models that see are often full; Milo waits for them once in a film, then only tries) `movedBy` guesses from the words: lights, and the sky where they speak of it. A picture with an empty border is noticed without a model (`bordered`) and painted again. The checks for bare or still scenes do not apply: a calm sky is no fault.
5. **The movement.** One WebGL shader: the camera past what is near (depth as for photos), hair and cloth in waves on every second frame, drifting sky, shimmering water, grain. Fights get drums, smears and short black-and-white frames: **three flashes a second at most** (`flashing`), because more can harm people.

Colours and camera lie in the pictures, so changing them means new pictures; words, voice, music and captions change as in every video. Blender and 3D are not used.

## Photos with depth

The arrangement `photo` shows one of the person's own photos over the whole screen, and the camera moves through it (`photo.ts`, a small shader of its own, in flat videos too). How near everything is comes from
Depth Anything V2 Small (Apache 2.0, 27 MB, the part `depth` of Milo media, downloaded on a click), which `depth.ts` runs in a process of its own (`depthProcess.ts`): about 1.3 seconds a photo on the processor. Without the model the camera moves over the flat photo.
This is not a body that can be seen from behind. The programs that make one (TripoSR and others) want about 6 GB on the graphics card and a Python of their own, so Milo has none of them.

## Clips by AI

At most two scenes (`MOST_CLIPS`) can be a few seconds of film by an AI model, and only when the person chose for this video who films (`Video.clips`): the video model of Milo media on this computer, or Agnes,
which is free and may learn from the description. Without either the choice is not shown. It is there for arranged videos only (free models, 3D, anime). The model that arranges the scenes writes what is filmed
(`clipLayout`); `clips.ts` takes the clip apart into pictures once, in `parts/clip-<hash of who, shape and words>`, so a going back finds them again and a clip never runs on a clock of its own. It lasts as long as the scene, slower where it is shorter.
A clip that fails is said in the talk, and the scene gets another arrangement.

## Changing one part

A wish on a video is first read without a model (`tweak.ts`, `plainly`): louder, quieter, slower, darker, warmer, calmer, larger captions, 3D, anime or flat, for the whole
video or “scene 2”. Only what is not plain goes to a model, which may choose from the same list of changes or send the wish on to the script. `Video.mix` is the sound,
`Video.tweak` and `VideoScene.tweak` are the look. A change of sound joins the film again without filming; a change of look films only the scenes it touches.
“Take back” restores the version before (`parts/before`, ten at most).

## Learning a look

`learn.ts`: Milo measures first (main colours, how often it cuts, how still it is, the beat of its music), then a model that sees gets one sheet of small pictures
and the numbers, and fills in a card: name, colours, letters, tempo, movement, a few plain sentences. Without a model that sees, the measured card is kept. Colours are moved until text can be read on them; two opposite colours
are never mixed for the ground, because that gives mud. A website (`publicSite.ts`, `site.ts`) must be public: addresses inside the home network are refused, also after a
forwarding. Looks are kept in the settings (`videos.looks`, 40 at most). Pictures, texts and logos of the example never go into a video.

## How it is directed

`DIRECTING` in `guides.ts` holds eleven rules for words and pictures, adapted from [cinetic](https://github.com/Leonxlnx/cinetic) (MIT, the notice is in `resources/cinetic.LICENSE.txt`):
one story, something carried from scene to scene, one subject at a time, one accent colour, no decoration without a reason. The model that looks at scenes asks for them too.

## How a page becomes a film

`stage.ts` opens the page in a window that is never shown, in a session in memory that reaches nothing outside of the
video's `parts` folder. Before the page's own scripts run, Milo replaces the clock, `requestAnimationFrame` and chance.
For each picture it sets the time (`window.draw(seconds)` and every CSS animation), waits until it is painted, and gives the
raw picture to FFmpeg. So a slow computer makes the same film as a fast one. About one second of work for one second of film.

Captions are laid over the page by Milo in a closed shadow root. On an upright video they stand from 1340 to 1470 pixels
(`CAPTIONS` in `shape.ts`) and the last 450 stay without words, because the apps put their buttons there.

Milo writes the music and the small sounds in `tune.ts`: no model, no download. The notes come from recorded instruments (`resources/band.ogg`, FluidR3, MIT,
made by `scripts/make-band.mjs`; `band.ts` reads them). `joinArgs.ts` cleans the voice, lets the music step back while somebody speaks, and brings the whole to an even loudness in three steps. It was measured, not judged by ear.

## Where things are

`src/shared/videos.ts` types and operations · `src/main/video/service.ts` the steps and what is kept · `maker.ts` what models
are asked · `stage.ts`, `film.ts`, `joinArgs.ts`, `shape.ts` filming · `measure.ts`, `look.ts` the checks · `words.ts` word times,
captions, `.srt` · `tune.ts`, `band.ts` music and sounds · `solid.ts`, `src/scene3d/` 3D · `tweak.ts` changes · `learn.ts`, `publicSite.ts`, `site.ts` looks · `src/main/servedPart.ts` films and pictures for Milo's window ·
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

Both shapes from one script, the user's own logo kept for every video, a routine that makes videos,
other languages than English, publishing.

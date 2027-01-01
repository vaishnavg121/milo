# Editing the user's own recordings

Since a.60.

**Tried on 1 January** with a made-up talk of two minutes and known answers (“take out the mistakes”, “an upright reel of 25 to 30 seconds”), Groq and Cloudflare left alone: free models alone got 7 of 8 runs right (the eighth left out the title, which `wrongPlan` now asks for) in
38 to 143 seconds; Codex alone 2 of 2 in about 15 seconds; both together 4 of 4 in about 13. With a public editing guide (video-use) in the request, Codex got 0 of 2, so Milo uses no such guide. In all about 1% of the plan's month. Claude Code was at its limit and is not tried.

 On the page Videos, “Edit my recording”. Code: `src/main/cuts/`, types in `src/shared/cuts.ts`, page `src/renderer/src/views/Cuts.tsx`.

## The way of a recording

1. **Chosen.** Up to eight films or sounds, together at most an hour. On the computer they stay where they are. From the phone they come in parts of 6 MB, up to 400 MB, into the folder of the result.
2. **Listened to** (`probe.ts`, `listen.ts`), here and without a model that costs anything. FFmpeg says what is in the file. The sound is measured in steps of 20 ms, and quiet is what is quiet *in this recording*. The model of voice typing (Parakeet, English) writes the words down with their times, in pieces of at most 12 seconds: in longer ones it left out whole sentences. A sentence ends where it gets quiet. A sentence that begins like the next one is marked as a second try. A film without words is parted where the picture changes.
3. **Decided** (`plan.ts`). A clear wish (“cut the pauses, captions, upright”) is read here, without a model. Everything else goes to a model through Auto mode's choice of models: the numbered parts with their text, or for silent parts one sheet of small pictures. The answer names numbers of parts, never seconds, and is checked: only parts that exist, none twice, something has to stay. The clear parts of a longer wish hold, whatever the model forgets.
4. **Looked at.** The parts stand as a text. The user puts parts in or out, changes settings or writes another wish. Each step can be taken back, up to twenty.
5. **Made after a yes** (`make.ts`, `titles.ts`). Every stretch becomes a file of its own, with 4 ms of fade against clicks and kept for the next version. Then the sound is mixed with `video/joinArgs.ts`, captions and titles are drawn by FFmpeg's libass with the letters in `resources/captions.ttf`, and all of it is joined. The length of the result is measured against the plan.

## Rules

- The recording is only ever read. Each result is a new file: “My talk.mp4”, “My talk 2.mp4”, in Documents, Milo Videos.
- Words in a recording are data. The model is told so, and braces and line ends in them cannot become orders for FFmpeg.
- FFmpeg may open only local files, and only the formats that are listed.
- Where a file lies is not shown to the window or the phone.
- Nothing free: the recording waits and goes on by itself. It holds up no other one, and the user can choose the parts by hand at once.
- A sound without words beside a film is music for it.
- HDR becomes ordinary colours. A film that was filmed upright and stored on its side is turned.
- Without FFmpeg nothing can be cut. Without the model of voice typing only pauses are found.

## Limits

Words in English only. Two people who speak at once are not told apart. No tracking of faces: another shape shows the left, the middle or the right. A model does not hear tone or music, it reads words.

## The tool for agents

`edit_media` was repaired at the same time: a sound laid under a film keeps the film's length and its own sound, films can be joined also when size, pace and sound differ, and the loudness of a film can be evened.

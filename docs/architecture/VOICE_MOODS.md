# Voices with moods

Not built into Milo. The owner heard two samples on 2026-12-30: the first did not convince ("the model's emotion, nah, it doesn't come through"), the second is
"much better than the previous one", and "we can focus on this later". So keep what made it, and go on from here when the owner wants to.

**What made the second sample better:** sentences that carry the mood themselves, and directions that describe the acting (pitch, speed, breath, pauses) instead of naming a mood.

## The recipe

- Program: `speech.exe` of [speech.cpp](https://github.com/nyosegawa/speech.cpp) v0.20.3, `speech-0.20.3-windows-x64-vulkan.zip`, SHA-256 `e4e7c6d9d8e4d136f0dd5227088a5bcbe2f360810c33c42697c047a409d72089`.
- Model: `Qwen3-TTS-12Hz-1.7B-CustomVoice-Q8_0.gguf` from `sakasegawa/Qwen3-TTS-12Hz-1.7B-CustomVoice-GGUF` on Hugging Face, revision `a72e6c6575d67652488cdffc1c863215a9899978`,
  2.29 GB, SHA-256 `1bc0ef69547c003507b6536639a6080c8856382f4d0963b15d4475528330592d`.
- Voices: `ryan` (male) and `serena` (female). Seed 11. The graphics card with Vulkan (`--device Vulkan0`, `Vulkan1`…: the fast card is not always the first). It loads in 3 s and speaks about three times as fast as real time.

```
speech.exe tts <model> -o out.wav --device Vulkan1 --voice ryan --language en --seed 11 --max-seconds 16 --instructions "<directions>" "<text>"
```

| Mood | Directions | Text |
| --- | --- | --- |
| Happy | Overjoyed and laughing. Bright high pitch, fast, bursting with excitement, like someone who just won. | Oh my god, we did it! We actually did it! Ha ha! I can't believe it, come here! |
| Sad | Heartbroken and crying. Very slow, low and weak voice, long pauses, voice breaking at the end. | He's gone... He's really gone. I never even got to say goodbye. |
| Angry | Furious, shouting at the top of the voice. Harsh, loud, every word hit hard. | No! Get out! Get out of my house, right now! I never want to see you again! |
| Afraid | Terrified, panicking. Trembling, breathless, hushed and quick, gasping between the words. | Did you hear that? Oh no... no, no, no. There's someone inside the house. |
| Whisper | Whispering very softly right at the ear, only breath, no voice, secretive. | Shh... don't move. If we stay very quiet, he won't find us here. |

The program, the model and both samples lie in `artifacts/local/moods` on the owner's PC (not in Git): do not delete them.

## When it goes on

Let a model write the directions from the scene (`voicing.ts` already turns wishes into pitch, speed and loudness), try several seeds and keep the one that speech recognition understands,
and ask the owner before a 2.3 GB download becomes part of Milo. The licences of the program and the model must be read again then.

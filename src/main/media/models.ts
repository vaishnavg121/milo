import type { ModelSource } from '../voice/model';

/**
 * What Milo downloads for pictures, videos and music on this computer, each only after the user's click. Every file has
 * one fixed revision, and is compared with its checksum before it is used.
 */
const hug = (repository: string, revision: string, file: string) => `https://huggingface.co/${repository}/resolve/${revision}/${file}`;

/** stable-diffusion.cpp (MIT), built by its own project. It runs on any graphics card with Vulkan. */
export const ENGINE = {
  name: 'sd-win-vulkan-x64.zip',
  url: 'https://github.com/leejet/stable-diffusion.cpp/releases/download/master-1352-400a530/sd-master-400a530-bin-win-vulkan-x64.zip',
  bytes: 23999917,
  sha256: '8deed846e8ca3d3aff009f64bbde37b23719b9484e8fd091382640bfecce694a',
};
/** Z-Image-Turbo (Apache 2.0). */
export const DRAWING: ModelSource = {
  base: '',
  files: [
    ENGINE,
    { name: 'vae.safetensors', bytes: 335304388, sha256: 'afc8e28272cd15db3919bacdb6918ce9c1ed22e96cb12c4d5ed0fba823529e38', url: hug('Comfy-Org/z_image_turbo', '6fc90a3b1b653e935a0d175e260736de25b84df5', 'split_files/vae/ae.safetensors') },
    { name: 'text.gguf', bytes: 2497281120, sha256: '3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597', url: hug('unsloth/Qwen3-4B-Instruct-2507-GGUF', 'a06e946bb6b655725eafa393f4a9745d460374c9', 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf') },
    { name: 'model.gguf', bytes: 3864250304, sha256: '14b375ab4f226bc5378f68f37e899ef3c2242b8541e61e2bc1aff40976086fbd', url: hug('leejet/Z-Image-Turbo-GGUF', 'c61c0e422dc8b541b7548cf33a4ef8302b0f8085', 'z_image_turbo-Q4_K.gguf') },
  ],
};
/**
 * Anima Turbo 1.1 by CircleStone Labs, for pictures like an anime film. Its licence is for uses that earn nothing; the pictures
 * themselves may be used for anything. So nothing of it is part of Milo: each user gets it from Hugging Face after seeing the licence.
 */
const anima = (name: string, file: string, bytes: number, sha256: string) => ({ name, bytes, sha256, url: hug('vanes430/Anima-Turbo-V1.1-GGUF', 'efdf070de980a52fc03027d2f6ed543cc1d87a8f', file) });
export const ANIME: ModelSource = {
  base: '',
  files: [
    ENGINE,
    anima('vae.safetensors', 'split_files/vae/qwen_image_vae.safetensors', 253806246, 'a70580f0213e67967ee9c95f05bb400e8fb08307e017a924bf3441223e023d1f'),
    anima('text.safetensors', 'split_files/text_encoders/qwen_3_06b_base.safetensors', 1192135096, 'cd2a512003e2f9f3cd3c32a9c3573f820bb28c940f73c57b1ddaa983d9223eba'),
    anima('model.gguf', 'anima-turbo-v1.1-Q8_0.gguf', 2239471744, '74d6c9251f34bc4152fda460dd7befaa9cec79946c270a378fee3d33048153bd'),
  ],
};
/** Wan 2.2 5B in its fast form, FastWan (Apache 2.0): three steps instead of many. */
export const VIDEO_MODEL: ModelSource = {
  base: '',
  files: [
    ENGINE,
    { name: 'vae.safetensors', bytes: 1409400960, sha256: 'e40321bd36b9709991dae2530eb4ac303dd168276980d3e9bc4b6e2b75fed156', url: hug('QuantStack/Wan2.2-TI2V-5B-GGUF', '57437632ddd08bdcbd1508c866aa22e126ed51d2', 'VAE/Wan2.2_VAE.safetensors') },
    { name: 'text.gguf', bytes: 3655145312, sha256: '17cf97a5bbbc60a646d6105b832b6f657ce904a8a1ad970e4b59df0c67584a40', url: hug('city96/umt5-xxl-encoder-gguf', 'b535255bee98c2b0a59ea7c0ae2dcd0c6657b3b7', 'umt5-xxl-encoder-Q4_K_M.gguf') },
    { name: 'model.gguf', bytes: 4210247200, sha256: '416a87e30f2328dbefd7666ac90b395ead74f443748ff31c83483ac4ac6121cc', url: hug('Green-Sky/FastWan2.2-TI2V-5B-FullAttn-GGUF', '3e8fe5537b1200654868aa24ea8d0f4012fb3a1e', 'FastWan2.2-TI2V-5B-q6_k.gguf') },
  ],
};
/** Depth Anything V2 Small (Apache 2.0): how far away the things in a photo are. */
export const DEPTH_MODEL: ModelSource = {
  base: '',
  files: [{ name: 'model.onnx', bytes: 27258801, sha256: 'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d', url: hug('onnx-community/depth-anything-v2-small', '4472b7362082ad9968fee890ca0f1e5aca36b93d', 'onnx/model_quantized.onnx') }],
};
/** yt-dlp, built by its own project, for public reels. It is a program of its own: nothing of it is part of Milo. */
export const REEL_READER: ModelSource = {
  base: '',
  files: [{ name: 'yt-dlp.exe', bytes: 23676803, sha256: '4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6', url: 'https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe' }],
};
/** speech.cpp (MIT), built by its own project. It runs on any graphics card with Vulkan. */
export const SPEECH_ENGINE = {
  name: 'speech-win-vulkan-x64.zip',
  url: 'https://github.com/nyosegawa/speech.cpp/releases/download/v0.20.3/speech-0.20.3-windows-x64-vulkan.zip',
  bytes: 21526457,
  sha256: 'e4e7c6d9d8e4d136f0dd5227088a5bcbe2f360810c33c42697c047a409d72089',
};
/** Qwen3-TTS 1.7B with voices that take directions (Apache 2.0). */
export const MOODS_MODEL: ModelSource = {
  base: '',
  files: [
    SPEECH_ENGINE,
    { name: 'model.gguf', bytes: 2287780352, sha256: '1bc0ef69547c003507b6536639a6080c8856382f4d0963b15d4475528330592d', url: hug('sakasegawa/Qwen3-TTS-12Hz-1.7B-CustomVoice-GGUF', 'a72e6c6575d67652488cdffc1c863215a9899978', 'Qwen3-TTS-12Hz-1.7B-CustomVoice-Q8_0.gguf') },
  ],
};
/** Stable Audio 3 Small Music (Stability AI Community License) in the small form that lsb prepared for ONNX. */
const music = (name: string, bytes: number, sha256: string, folder = 'onnx') => ({ name, bytes, sha256, url: hug('lsb/stable-audio-3-small-music-onnx', 'd523962dc41a9c632a4928ff9e02538bb11f1806', `${folder}/${name}`) });
export const MUSIC_MODEL: ModelSource = {
  base: '',
  files: [
    music('tokenizer.json', 34362428, '923de64f4705efd22f6880dc5e6a9b2993de2706a03d0d48773e0173e32a074f', 'tokenizer'),
    music('number_conditioner.onnx', 798844, '959b835bca06d6224ff67d13a374adcbb322b85f644ddb1b671618483d4399fc'),
    music('text_encoder_q4.onnx', 2232988, '8677dd1e78cb0d587323c71228c3cb5cc5665ae859a5a016b3d4d35d9b4c2c00'),
    music('text_encoder_q4_chunk_0.data', 98304000, 'e0ba3442706d7c667737588bdde18f5ea93c586a7f2b9b5e93cb7aab66fb7a84'),
    music('text_encoder_q4_chunk_1.data', 99418112, 'f625dbba3a64be52803dc1e0271a19b72c3faee9098d7f1c538f1d79ce44b048'),
    music('text_encoder_q4_chunk_2.data', 14811136, 'c201c674073d2d50e0be25813634be7fd80f9d0665de383568e4297c99b482b1'),
    music('dit_q4.onnx', 5929366, '28bd338559828e59a24a6a53b0c572be812b6b37c01d128805ad52e1182045e5'),
    music('dit_q4_chunk_0.data', 96468992, '820a926d7fe530b57858e1f28514e4f73f4b8adace4ea86150af1474ba17e2c4'),
    music('dit_q4_chunk_1.data', 99614720, 'aef2ba5b21b2b075aa4deddd220bdaf3ec62c5d5ec1e0442e289daab8cfc02d8'),
    music('dit_q4_chunk_2.data', 99614720, '7b18d3acd769c1b071768a4da71f9ade71d75ad1ec49cb043ac899867525b06f'),
    music('dit_q4_chunk_3.data', 84451328, '4357e4c777f9f90d7e35e805471b7964e7f220716cab92a0c55d1c300f65c622'),
    music('decoder_q4.onnx', 1653261, 'c096325b7909ec84ada0b403f66e05c10745799f8ae5daee1f2739d6ff9fccaf'),
    music('decoder_q4_chunk_0.data', 44894208, 'd30ef4db0559ac0cb01d1c92816c6a8fceeb5736194636b3dd8aff2a2c7d2e92'),
  ],
};
/** Stable Audio 3 Small SFX, its sister for sound effects. It reads words and writes sound with the same files as the music. */
const effect = (name: string, bytes: number, sha256: string) => ({ name, bytes, sha256, url: hug('phanlipo/stable-audio-3-small-sfx-onnx', '88433a2fd4b51016c924dc98d21b376d760d6c04', `onnx/${name}`) });
export const EFFECTS_MODEL: ModelSource = {
  base: '',
  files: [
    ...MUSIC_MODEL.files.filter((f) => /^(tokenizer|text_encoder_q4_chunk|decoder)/.test(f.name)),
    effect('number_conditioner.onnx', 798844, '9169042bd545d619cabe361de3b44bb77cad3e6ab3439db46f02688ef10742de'),
    effect('text_encoder_q4.onnx', 3019351, '98127d39b6badb2e5cda1add87b94e6d845bc6d6b436261488e6af2b6cda7e57'),
    effect('dit_q4.onnx', 5929366, '095fd835409a504000d82cd9ab6f9fcee01abfff6bc2e208b63451dcff1634eb'),
    effect('dit_q4_chunk_0.data', 96468992, '2878bd90edbccab3df4a7b3e67e606ce56a4a23df13595e1e5eca7410e3f4bbe'),
    effect('dit_q4_chunk_1.data', 99614720, '56f2fd4046c67b20c891c0a6a07c6f99060359d62e3935592969263aee2c12c9'),
    effect('dit_q4_chunk_2.data', 99614720, '5446c090d193ed8d447e6150408b58b1b7a934c7313236db22451452508a77ad'),
    effect('dit_q4_chunk_3.data', 84451328, '5a6d4e95e8089da0b3981cfdff6d1f9126117bd6af6e98414f6d46f566ebd26c'),
  ],
};

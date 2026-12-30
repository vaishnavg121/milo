import { VOICE_RATE } from '../../shared/voice';
import { onPhone } from './device';

export type Capture = { stop: () => void };

/** Why the microphone cannot be used, in words that help. */
export function microphoneProblem(e: unknown) {
  const name = (e as DOMException)?.name;
  if (onPhone && (name === 'NotAllowedError' || name === 'NotReadableError')) return name === 'NotAllowedError' ? 'Milo may not use the microphone. Allow it in Android under Settings, Apps, Milo, Permissions.' : 'Another app is using the microphone.';
  if (name === 'NotFoundError') return 'Milo finds no microphone. Connect one and try again.';
  if (name === 'NotAllowedError') return 'Windows does not let Milo use the microphone. Open Windows Settings > Privacy & security > Microphone and turn on access for desktop apps.';
  if (name === 'NotReadableError') return 'Milo cannot use the microphone. Another app may be using it, or Windows blocks it in Settings > Privacy & security > Microphone.';
  return (e as Error)?.message || 'Milo cannot use the microphone.';
}

/** Gives the microphone's sound in short pieces of 16-bit samples, until it is stopped. */
export async function capture(piece: (samples: Int16Array) => void, ended: () => void): Promise<Capture> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
  const context = new AudioContext({ sampleRate: VOICE_RATE });
  const stop = () => {
    stream.getTracks().forEach((t) => t.stop());
    if (context.state !== 'closed') void context.close();
  };
  try {
    await context.audioWorklet.addModule(new URL('voice/capture.js', document.baseURI).href);
    const node = new AudioWorkletNode(context, 'milo-capture', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
    node.port.onmessage = (e: MessageEvent<Int16Array>) => piece(e.data);
    context.createMediaStreamSource(stream).connect(node);
    stream.getAudioTracks()[0].onended = ended;
    await context.resume();
    return { stop };
  } catch (e) {
    stop();
    throw e;
  }
}

// Passes the microphone's sound on in pieces of a tenth of a second, as 16-bit samples.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.piece = new Int16Array(1600);
    this.filled = 0;
  }
  process(inputs) {
    const channel = inputs[0][0];
    if (channel)
      for (const sample of channel) {
        this.piece[this.filled++] = Math.max(-1, Math.min(1, sample)) * 32767;
        if (this.filled === this.piece.length) {
          this.port.postMessage(this.piece.slice());
          this.filled = 0;
        }
      }
    return true;
  }
}
registerProcessor('milo-capture', Capture);

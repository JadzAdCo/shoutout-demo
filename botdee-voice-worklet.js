/* REVIEW LOCK: do not change without Claude review (owner rule .cursor/rules/botdee-voice-review-lock.mdc). */
/* BOT DEE Voice beta — mic capture AudioWorklet.
   Downmixes to mono, downsamples to 16 kHz (box filter), posts Int16 PCM frames of ~100 ms to botdee-voice.js. */
class BotDeeVoiceCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.acc = 0;
    this.sum = 0;
    this.n = 0;
    this.frame = new Int16Array(1600);
    this.fill = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const channels = input.length;
    const len = input[0].length;
    for (let i = 0; i < len; i += 1) {
      let x = 0;
      for (let c = 0; c < channels; c += 1) x += input[c][i];
      this.sum += x / channels;
      this.n += 1;
      this.acc += 1;
      if (this.acc >= this.ratio) {
        const v = Math.max(-1, Math.min(1, this.sum / this.n));
        this.frame[this.fill] = v < 0 ? v * 0x8000 : v * 0x7fff;
        this.fill += 1;
        this.sum = 0;
        this.n = 0;
        this.acc -= this.ratio;
        if (this.fill === this.frame.length) {
          this.port.postMessage(this.frame.buffer, [this.frame.buffer]);
          this.frame = new Int16Array(1600);
          this.fill = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor("botdee-voice-capture", BotDeeVoiceCapture);

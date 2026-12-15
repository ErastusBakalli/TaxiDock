class TaxiDockAudioFrames extends AudioWorkletProcessor {
  constructor() {
    super();
    this.length = Math.round(sampleRate / 50);
    this.frame = new Float32Array(this.length);
    this.offset = 0;
    this.epoch = null;
    this.port.onmessage = ({ data }) => {
      this.offset = 0;
      this.epoch = data;
    };
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (this.epoch === null || !channel) return true;
    let offset = 0;
    while (offset < channel.length) {
      const length = Math.min(this.length - this.offset, channel.length - offset);
      this.frame.set(channel.subarray(offset, offset + length), this.offset);
      this.offset += length;
      offset += length;
      if (this.offset === this.length) {
        this.port.postMessage({ epoch: this.epoch, frame: this.frame }, [this.frame.buffer]);
        this.frame = new Float32Array(this.length);
        this.offset = 0;
      }
    }
    return true;
  }
}

registerProcessor('taxidock-frames', TaxiDockAudioFrames);

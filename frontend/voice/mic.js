/**
 * 마이크 소리를 16kHz 한 줄로 바꿔 40ms씩 보낸다(AudioWorklet).
 * 기기의 빠르기 그대로 받아 여기서 바꾼다: 16kHz로 열면 소리가 들어오지 않는 기기가 있다.
 */
/* global AudioWorkletProcessor, registerProcessor, sampleRate */
const RATE = 16000;
const SIZE = 640;

class Mic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / RATE;
    /** 다음에 읽을 자리. 앞 묶음의 마지막 소리가 -1이다 */
    this.at = 0;
    this.before = 0;
    this.smoothBefore = 0;
    this.out = [];
  }

  process(inputs) {
    const sound = inputs[0]?.[0];
    if (!sound) return true;
    const { step } = this;
    const last = sound.length - 1;
    // 빠르기를 낮추기 전에 높은 소리를 눌러 둔다
    const smooth = step < 2 ? sound : sound.map((one, i) => ((i ? sound[i - 1] : this.before) + one + sound[Math.min(i + 1, last)]) / 3);
    let { at } = this;
    for (; at < last; at += step) {
      const left = Math.floor(at);
      const from = left < 0 ? this.smoothBefore : smooth[left];
      this.out.push(from + (smooth[left + 1] - from) * (at - left));
    }
    this.at = at - sound.length;
    this.before = sound[last];
    this.smoothBefore = smooth[last];
    while (this.out.length >= SIZE) {
      const pcm = Float32Array.from(this.out.splice(0, SIZE));
      this.port.postMessage(pcm, [pcm.buffer]);
    }
    return true;
  }
}
registerProcessor("altsis-mic", Mic);

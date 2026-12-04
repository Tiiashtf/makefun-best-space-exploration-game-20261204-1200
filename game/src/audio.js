// KESTREL: every sound is synthesized with WebAudio — no audio files, no
// network. A soft ambient pad runs under play; thrust is filtered noise whose
// gain follows the throttle; events are short oscillator phrases.

/** Create the sound engine. It stays silent until unlock() runs on a gesture. */
export function createAudio() {
  let ctx = null;
  let master = null;
  let padNodes = null;
  let thrustGain = null;
  let thrustSource = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  /** Start the context and the ambient pad. Call from a click or keypress. */
  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') void ctx.resume();
    if (padNodes) return;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.05;
    padGain.connect(master);
    const freqs = [110, 164.81, 220, 277.18];
    const oscillators = freqs.map((freq, index) => {
      const osc = ctx.createOscillator();
      osc.type = index % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = index * 3 - 4;
      const gain = ctx.createGain();
      gain.gain.value = index === 0 ? 0.6 : 0.25;
      osc.connect(gain);
      gain.connect(padGain);
      osc.start();
      return osc;
    });
    // Slow breathing on the pad so it never sits flat.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain);
    lfoGain.connect(padGain.gain);
    lfo.start();
    // Thrust: looped noise through a low-pass filter, gain driven by throttle.
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    thrustSource = ctx.createBufferSource();
    thrustSource.buffer = buffer;
    thrustSource.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    thrustGain = ctx.createGain();
    thrustGain.gain.value = 0;
    thrustSource.connect(filter);
    filter.connect(thrustGain);
    thrustGain.connect(master);
    thrustSource.start();
    padNodes = { oscillators, lfo, padGain };
  }

  /** Short tone: one oscillator, a quick attack and an exponential fade. */
  function tone(freq, duration, type, volume, delay = 0) {
    if (!ctx || muted) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  return {
    unlock,
    /** Throttle 0..1: the engine hum follows it. */
    setThrust(level) {
      if (!ctx || !thrustGain || muted) return;
      thrustGain.gain.setTargetAtTime(level * 0.12, ctx.currentTime, 0.08);
    },
    scan() {
      tone(880, 0.5, 'sine', 0.16);
      tone(1318, 0.7, 'sine', 0.1, 0.08);
    },
    surveyTick() {
      tone(660, 0.12, 'sine', 0.08);
    },
    surveyDone() {
      tone(523.25, 0.25, 'triangle', 0.14);
      tone(659.25, 0.25, 'triangle', 0.14, 0.09);
      tone(783.99, 0.45, 'triangle', 0.16, 0.18);
    },
    artifact() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, index) => {
        tone(freq, 0.5, 'sine', 0.12, index * 0.1);
      });
    },
    dock() {
      tone(220, 0.2, 'square', 0.06);
      tone(330, 0.3, 'square', 0.05, 0.08);
    },
    hit() {
      tone(90, 0.3, 'sawtooth', 0.2);
      tone(55, 0.4, 'square', 0.14, 0.02);
    },
    win() {
      [392, 523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
        tone(freq, 0.8, 'triangle', 0.13, index * 0.13);
      });
    },
    lose() {
      [330, 262, 196, 131].forEach((freq, index) => {
        tone(freq, 0.6, 'sine', 0.12, index * 0.18);
      });
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}

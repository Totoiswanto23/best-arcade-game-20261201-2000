// All sound is synthesized with WebAudio: short oscillator blips and filtered noise, no
// audio files. The context is created on the first player gesture, so autoplay rules never
// block the game, and M mutes everything at once.

const MASTER_VOLUME = 0.22;

/** Build the sound board. Every effect is a function; call muted() to flip the mute. */
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let hum = null;

  /** Create (or reuse) the AudioContext and its master gain. Null until a gesture allows it. */
  function ensure() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return context;
    }
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = muted ? 0 : MASTER_VOLUME;
      master.connect(context.destination);
    } catch {
      return null;
    }
    return context;
  }

  /** A tone that slides from `fromHz` to `toHz` over `seconds`, then stops. */
  function tone({ fromHz, toHz, seconds, type = 'square', volume = 0.5, delay = 0 }) {
    const ctx = ensure();
    if (!ctx || !master) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fromHz, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  /** A burst of white noise through a low-pass filter: explosions and impacts. */
  function noise({ seconds, volume = 0.6, cutoff = 1200, delay = 0 }) {
    const ctx = ensure();
    if (!ctx || !master) return;
    const start = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
  }

  /** Warm up the context from a user gesture (click or key), so later sounds play at once. */
  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  }

  /** A soft two-oscillator hum under the title and play screens. Starts on first unlock. */
  function startHum() {
    const ctx = ensure();
    if (!ctx || !master || hum) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 52;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = 78.5;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(master);
    osc.start();
    osc2.start();
    hum = { osc, osc2, gain };
  }

  return {
    unlock,
    startHum,
    /** Flip the mute; returns the new muted state. */
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : MASTER_VOLUME;
      return muted;
    },
    isMuted() {
      return muted;
    },
    laser() {
      tone({ fromHz: 880, toHz: 220, seconds: 0.09, type: 'square', volume: 0.22 });
    },
    rockBreak(size) {
      noise({ seconds: 0.28 + size * 0.08, volume: 0.55, cutoff: 900 + size * 300 });
      tone({ fromHz: 160, toHz: 40, seconds: 0.25, type: 'triangle', volume: 0.4 });
    },
    /** Pickup chime climbs in pitch with the combo multiplier, so a hot streak sounds hot. */
    crystal(multiplier) {
      const base = 520 * (1 + (multiplier - 1) * 0.09);
      tone({ fromHz: base, toHz: base * 1.5, seconds: 0.12, type: 'sine', volume: 0.5 });
      tone({ fromHz: base * 2, toHz: base * 2.4, seconds: 0.14, type: 'sine', volume: 0.25, delay: 0.05 });
    },
    daring() {
      tone({ fromHz: 980, toHz: 1560, seconds: 0.16, type: 'triangle', volume: 0.45 });
    },
    shieldUp() {
      tone({ fromHz: 320, toHz: 960, seconds: 0.3, type: 'sine', volume: 0.4 });
      tone({ fromHz: 640, toHz: 1280, seconds: 0.3, type: 'sine', volume: 0.2, delay: 0.08 });
    },
    shieldBreak() {
      noise({ seconds: 0.2, volume: 0.4, cutoff: 2400 });
      tone({ fromHz: 700, toHz: 180, seconds: 0.2, type: 'sawtooth', volume: 0.3 });
    },
    shipHit() {
      noise({ seconds: 0.5, volume: 0.7, cutoff: 700 });
      tone({ fromHz: 220, toHz: 30, seconds: 0.5, type: 'sawtooth', volume: 0.5 });
    },
    waveClear() {
      [523, 659, 784].forEach((hz, i) => tone({ fromHz: hz, toHz: hz, seconds: 0.18, type: 'triangle', volume: 0.4, delay: i * 0.09 }));
    },
    waveStart() {
      tone({ fromHz: 196, toHz: 392, seconds: 0.25, type: 'square', volume: 0.3 });
      tone({ fromHz: 294, toHz: 587, seconds: 0.25, type: 'square', volume: 0.2, delay: 0.1 });
    },
    gameOver() {
      [392, 311, 233, 175].forEach((hz, i) => tone({ fromHz: hz, toHz: hz * 0.94, seconds: 0.32, type: 'triangle', volume: 0.4, delay: i * 0.18 }));
    },
    click() {
      tone({ fromHz: 660, toHz: 660, seconds: 0.06, type: 'sine', volume: 0.3 });
    },
  };
}

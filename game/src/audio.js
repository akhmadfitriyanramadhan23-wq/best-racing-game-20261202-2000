// Synthesised sound, no audio files: an engine hum that follows speed, a skid noise, the
// countdown beeps and a checkpoint chime. Everything is guarded, so a browser without audio
// (or a headless screenshot run) simply stays silent.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let enabled = true;

  function ensure() {
    if (ctx || !enabled) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { enabled = false; return null; }
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = ctx.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1400;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter).connect(skidGain).connect(ctx.destination);
      skidSource.start();
    } catch {
      enabled = false;
      ctx = null;
    }
    return ctx;
  }

  function beep(freq, seconds, when, type) {
    const c = ensure();
    if (!c) return;
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.12, c.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + when + seconds);
      osc.connect(gain).connect(c.destination);
      osc.start(c.currentTime + when);
      osc.stop(c.currentTime + when + seconds + 0.02);
    } catch {
      // A beep that cannot play is skipped, never fatal.
    }
  }

  return {
    /** Call from any user gesture: browsers only allow audio after one. */
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
    },
    /** Engine pitch and skid follow the player's speed and drift, every frame. */
    update(speed, topSpeed, drifting, racing) {
      const c = ensure();
      if (!c || !engineGain) return;
      try {
        const ratio = Math.min(1, speed / Math.max(1, topSpeed));
        engineOsc.frequency.setTargetAtTime(55 + ratio * 220, c.currentTime, 0.05);
        engineGain.gain.setTargetAtTime(racing ? 0.05 + ratio * 0.05 : 0, c.currentTime, 0.1);
        skidGain.gain.setTargetAtTime(drifting && racing ? 0.09 : 0, c.currentTime, 0.05);
      } catch {
        // Audio is decoration; a failure never stops the game.
      }
    },
    countdown(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 0);
    },
    chime() {
      beep(660, 0.12, 0);
      beep(990, 0.2, 0.1, 'sine');
    },
    pickup() {
      beep(520, 0.08, 0, 'sine');
      beep(780, 0.12, 0.07, 'sine');
    },
    scrape() {
      beep(180, 0.15, 0, 'sawtooth');
    },
    finish() {
      beep(523, 0.15, 0, 'sine');
      beep(659, 0.15, 0.15, 'sine');
      beep(784, 0.3, 0.3, 'sine');
    },
  };
}

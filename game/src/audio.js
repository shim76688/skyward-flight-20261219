// audio.js — everything synthesised: a puttering engine, wind rush that
// follows airspeed, and little brass chimes for objectives. No samples.
export function makeAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return false; }
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(low).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const wind = ctx.createBufferSource(); wind.buffer = buffer; wind.loop = true;
    const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 700; band.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    wind.connect(band).connect(windGain).connect(ctx.destination);
    wind.start();
    return true;
  }
  function tone(freq, when, dur, vol, type = 'triangle') {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx.currentTime + when);
    g.gain.linearRampToValueAtTime(vol, ctx.currentTime + when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + dur);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + when); o.stop(ctx.currentTime + when + dur + 0.05);
  }
  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; if (muted && engineGain) engineGain.gain.value = 0; return muted; },
    update(throttle, speed, flying) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(52 + throttle * 88, t, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0, t, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speed / 1400) : 0, t, 0.15);
    },
    chime(good = true) {
      if (!ensure()) return;
      if (good) { tone(880, 0, 0.35, 0.12); tone(1318, 0.09, 0.45, 0.1); }
      else { tone(220, 0, 0.4, 0.12, 'square'); tone(185, 0.12, 0.5, 0.1, 'square'); }
    },
    thud() { if (ensure()) tone(64, 0, 0.5, 0.3, 'sine'); },
    stallHorn() { if (ensure()) tone(1180, 0, 0.16, 0.05, 'square'); },
  };
}

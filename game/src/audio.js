// Tiny synthesized sound: no audio files, just oscillators shaped per event.
// A slow two-note marsh drone loops quietly under the battle.
let ctx = null;
let muted = false;

export function setMuted(v) { muted = v; }
export const isMuted = () => muted;

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  const ac = ensure();
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

export function sfx(name) {
  if (muted) return;
  switch (name) {
    case 'select': tone(660, 0.07, 'triangle', 0.05); break;
    case 'move': tone(220, 0.12, 'sine', 0.05, 330); break;
    case 'hit': tone(160, 0.16, 'square', 0.07, 70); tone(520, 0.08, 'triangle', 0.05, 300); break;
    case 'crit': tone(880, 0.2, 'square', 0.07, 1400); tone(1320, 0.24, 'triangle', 0.06, null, 0.06); break;
    case 'miss': tone(900, 0.14, 'sine', 0.04, 500); break;
    case 'heal': tone(523, 0.18, 'sine', 0.06); tone(784, 0.26, 'sine', 0.06, null, 0.1); break;
    case 'turn': tone(392, 0.16, 'triangle', 0.06); tone(587, 0.22, 'triangle', 0.06, null, 0.12); break;
    case 'enemy': tone(196, 0.3, 'sawtooth', 0.045, 147); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.07, null, i * 0.13)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'sine', 0.07, null, i * 0.16)); break;
  }
}

let droneStarted = false;
// Called on the first user gesture; browsers refuse audio before that.
export function startDrone() {
  if (droneStarted || muted) return;
  const ac = ensure();
  if (!ac) return;
  droneStarted = true;
  const loop = () => {
    if (!muted) { tone(110, 2.6, 'sine', 0.022); tone(165, 2.6, 'sine', 0.014, null, 0.4); }
    setTimeout(loop, 2800);
  };
  loop();
}

// WebAudio diye banano music + sound effects. Kono audio file lage na!
let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let step = 0;
let voiceAudio = null;

// Happy C-major loop: chord arpeggio + bass. Note frequencies (Hz).
const MELODY = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 440.0,
                523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 587.33, 523.25];
const BASS = [130.81, 196.0, 174.61, 196.0];

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

function tone(freq, dur, type = 'sine', vol = 0.15, when = 0, slideTo = null) {
  if (!ensureCtx()) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g); g.connect(master);
  osc.start(t); osc.stop(t + dur + 0.05);
}

function noiseBurst(dur, vol = 0.12, freq = 900) {
  if (!ensureCtx()) return;
  const t = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(t);
}

export function startMusic() {
  if (!ensureCtx() || musicTimer) return;
  const tick = () => {
    if (muted) return;
    const note = MELODY[step % MELODY.length];
    tone(note, 0.34, 'triangle', 0.055);
    tone(note * 2, 0.2, 'sine', 0.018);
    if (step % 4 === 0) tone(BASS[(step / 4) % BASS.length | 0], 0.9, 'sine', 0.07);
    step++;
  };
  tick();
  musicTimer = setInterval(tick, 300);
}

function setMasterGain(value) {
  if (!master) return;
  if (ctx && master.gain.setTargetAtTime) {
    master.gain.setTargetAtTime(value, ctx.currentTime, 0.08);
  } else {
    master.gain.value = value;
  }
}

// Ekbare ekta voice-i bajbe. Voice cholar somoy music/sfx halka duck hobe.
export function stopVoice() {
  if (voiceAudio) {
    try { voiceAudio.pause(); voiceAudio.currentTime = 0; } catch (e) { /* ignore */ }
    voiceAudio = null;
  }
  setMasterGain(muted ? 0 : 0.9);
}

export function preloadVoiceAudio(url) {
  const audio = new Audio(url);
  audio.preload = 'auto';
  try { audio.load(); } catch (e) { /* missing file hole pore text-i cholbe */ }
  return audio;
}

export function playVoiceAudio(audioOrUrl) {
  stopVoice();
  if (muted) return null;
  const audio = typeof audioOrUrl === 'string' ? new Audio(audioOrUrl) : audioOrUrl;
  if (!audio) return null;
  voiceAudio = audio;
  audio.volume = 0.95;
  const finish = () => {
    if (voiceAudio === audio) {
      voiceAudio = null;
      setMasterGain(muted ? 0 : 0.9);
    }
  };
  audio.onended = finish;
  audio.onerror = finish;
  setMasterGain(0.32);
  try {
    const promise = audio.play();
    if (promise && promise.catch) promise.catch(finish);
  } catch (e) {
    finish();
    return null;
  }
  return audio;
}

export const isVoicePlaying = () =>
  !!voiceAudio && !voiceAudio.paused && !voiceAudio.ended;

export function setMuted(m) {
  muted = m;
  if (m) stopVoice();
  setMasterGain(m ? 0 : 0.9);
  return muted;
}
export const isMuted = () => muted;

export const sfx = {
  coin() { tone(987.77, 0.12, 'square', 0.05); tone(1318.5, 0.22, 'square', 0.05, 0.07); },
  star() { [659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.3, 'triangle', 0.09, i * 0.08)); },
  jump() { tone(300, 0.22, 'sine', 0.1, 0, 640); },
  splash() { noiseBurst(0.35, 0.14, 700); },
  bark() { tone(420, 0.09, 'sawtooth', 0.08, 0, 240); tone(420, 0.09, 'sawtooth', 0.08, 0.14, 240); },
  pop() { tone(500, 0.12, 'sine', 0.1, 0, 900); },
  buy() { tone(783.99, 0.15, 'triangle', 0.1); tone(1046.5, 0.25, 'triangle', 0.1, 0.1); },
  quest() { [523.25, 659.25, 783.99].forEach((f, i) => tone(f, 0.35, 'triangle', 0.09, i * 0.11)); },
  achievement() { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.45, 'triangle', 0.1, i * 0.1)); },
  door() { noiseBurst(0.15, 0.06, 400); tone(220, 0.18, 'triangle', 0.06, 0.05, 180); },
  fish() { noiseBurst(0.3, 0.12, 800); tone(880, 0.2, 'triangle', 0.09, 0.1); tone(1174.7, 0.3, 'triangle', 0.09, 0.22); },
  firework() { noiseBurst(0.7, 0.16, 300); },
  place() { tone(240, 0.1, 'square', 0.06, 0, 180); },
  bell() { tone(1567.98, 0.8, 'sine', 0.07); },
};

// EMBER ISLE — every sound is synthesised live with WebAudio. No audio files,
// no network: the game ships silent assets and makes its own noise.
let ctx = null;
let master = null;

export function ensureAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
}

export function playSound(kind) {
  if (!ensureAudio()) return;
  switch (kind) {
    case 'chop': // axe thock
      noiseBurst(0.09, 0.5, 900);
      tone(140, 0.08, 'triangle', 0.3, 70);
      break;
    case 'fell': // tree goes down
      noiseBurst(0.35, 0.4, 500);
      tone(90, 0.35, 'sine', 0.4, 40);
      break;
    case 'mine': // stone crack
      noiseBurst(0.07, 0.55, 2400);
      tone(220, 0.06, 'square', 0.12, 110);
      break;
    case 'pick': // berry pluck
      tone(660, 0.09, 'sine', 0.3, 990);
      break;
    case 'eat':
      tone(420, 0.1, 'sine', 0.3, 300);
      tone(520, 0.1, 'sine', 0.25, 380);
      break;
    case 'craft': // hammer + chime
      tone(520, 0.12, 'triangle', 0.35);
      tone(780, 0.18, 'triangle', 0.3);
      break;
    case 'signal': // rescue flare whoosh
      noiseBurst(0.7, 0.35, 1800);
      tone(300, 0.7, 'sawtooth', 0.12, 900);
      break;
    case 'hurt': // wolf bite
      tone(180, 0.18, 'sawtooth', 0.4, 60);
      noiseBurst(0.12, 0.4, 700);
      break;
    case 'howl': // distant wolf
      tone(520, 1.1, 'sine', 0.14, 760);
      tone(780, 0.9, 'sine', 0.07, 1040);
      break;
    case 'win': // rescue horn
      tone(392, 0.4, 'triangle', 0.35);
      tone(523, 0.4, 'triangle', 0.35);
      tone(659, 0.7, 'triangle', 0.35);
      break;
    case 'lose':
      tone(220, 0.5, 'sine', 0.3, 110);
      tone(165, 0.8, 'sine', 0.3, 82);
      break;
    case 'click':
      tone(880, 0.05, 'sine', 0.2);
      break;
    default:
      break;
  }
}

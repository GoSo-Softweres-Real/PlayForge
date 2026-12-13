import { bus } from './state.js';
import { icon, esc, h } from './util.js';

let soundEnabled = true;
try {
  soundEnabled = localStorage.getItem('pf_sound') !== 'off';
} catch {}

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = soundEnabled;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  setEnabled(value) {
    this.enabled = !!value;
    try {
      localStorage.setItem('pf_sound', this.enabled ? 'on' : 'off');
    } catch {}
    if (this.enabled) this.init();
  }

  isEnabled() {
    return this.enabled;
  }

  tone({ freq = 440, endFreq = null, type = 'sine', dur = 0.12, gain = 0.5, delay = 0, attack = 0.008 }) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  noise({ dur = 0.08, gain = 0.2, delay = 0, highpass = 600 } = {}) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpass;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(now);
  }

  play(name) {
    if (!this.enabled) return;
    switch (name) {
      case 'click':
        this.tone({ freq: 620, endFreq: 480, type: 'triangle', dur: 0.05, gain: 0.16 });
        break;
      case 'hover':
        this.tone({ freq: 300, endFreq: 260, type: 'sine', dur: 0.04, gain: 0.05 });
        break;
      case 'back':
        this.tone({ freq: 420, endFreq: 280, type: 'triangle', dur: 0.08, gain: 0.12 });
        break;
      case 'notify':
        this.tone({ freq: 880, type: 'sine', dur: 0.09, gain: 0.2 });
        this.tone({ freq: 1320, type: 'sine', dur: 0.12, gain: 0.16, delay: 0.08 });
        break;
      case 'message':
        this.tone({ freq: 520, endFreq: 700, type: 'sine', dur: 0.07, gain: 0.14 });
        break;
      case 'coin':
        this.tone({ freq: 1046, type: 'square', dur: 0.05, gain: 0.1 });
        this.tone({ freq: 1568, type: 'square', dur: 0.09, gain: 0.1, delay: 0.05 });
        break;
      case 'go':
        this.tone({ freq: 880, type: 'sawtooth', dur: 0.12, gain: 0.18 });
        break;
      case 'countdown':
        this.tone({ freq: 440, type: 'triangle', dur: 0.08, gain: 0.13 });
        break;
      case 'score':
        this.tone({ freq: 400, endFreq: 900, type: 'square', dur: 0.12, gain: 0.15 });
        break;
      case 'hit':
        this.tone({ freq: 220, endFreq: 120, type: 'square', dur: 0.05, gain: 0.2 });
        this.noise({ dur: 0.04, gain: 0.08, highpass: 1200 });
        break;
      case 'wall':
        this.tone({ freq: 300, endFreq: 200, type: 'triangle', dur: 0.04, gain: 0.08 });
        break;
      case 'flip':
        this.tone({ freq: 700, endFreq: 900, type: 'sine', dur: 0.06, gain: 0.1 });
        break;
      case 'match':
        this.tone({ freq: 784, type: 'sine', dur: 0.08, gain: 0.14 });
        this.tone({ freq: 1046, type: 'sine', dur: 0.1, gain: 0.12, delay: 0.07 });
        break;
      case 'wrong':
        this.tone({ freq: 180, endFreq: 140, type: 'sawtooth', dur: 0.15, gain: 0.12 });
        break;
      case 'win':
        [523, 659, 784, 1046].forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.16, gain: 0.16, delay: i * 0.09 }));
        break;
      case 'lose':
        [392, 330, 262].forEach((f, i) => this.tone({ freq: f, type: 'sine', dur: 0.2, gain: 0.14, delay: i * 0.12 }));
        break;
      case 'draw':
        this.tone({ freq: 440, type: 'sine', dur: 0.15, gain: 0.12 });
        this.tone({ freq: 440, type: 'sine', dur: 0.15, gain: 0.1, delay: 0.16 });
        break;
      case 'levelup':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.18, gain: 0.15, delay: i * 0.075 }));
        break;
      case 'error':
        this.tone({ freq: 150, endFreq: 110, type: 'square', dur: 0.18, gain: 0.12 });
        break;
      case 'swoosh':
        this.noise({ dur: 0.12, gain: 0.06, highpass: 1500 });
        break;
      case 'tick':
        this.tone({ freq: 1000, type: 'square', dur: 0.02, gain: 0.06 });
        break;
      default:
        this.tone({ freq: 520, type: 'sine', dur: 0.05, gain: 0.1 });
    }
  }
}

export const sound = new SoundEngine();

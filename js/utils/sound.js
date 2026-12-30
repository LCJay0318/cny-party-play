/**
 * Web Audio API 輕量節慶音效合成器（免外部音檔、不破音、支援一鍵靜音）
 */
const MUTE_KEY = 'cny_party_muted';

class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem(MUTE_KEY) === '1';
  }

  ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    if (!this.muted) this.tap();
    return this.muted;
  }

  tone(freq, duration = 0.12, type = 'triangle', gainVal = 0.12, delay = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  tap() {
    this.tone(520, 0.06, 'sine', 0.08);
  }

  join() {
    this.tone(523.25, 0.1, 'triangle', 0.1, 0);
    this.tone(659.25, 0.14, 'triangle', 0.1, 0.07);
  }

  flip() {
    this.tone(440, 0.08, 'sine', 0.09, 0);
    this.tone(660, 0.12, 'triangle', 0.09, 0.05);
  }

  vote() {
    this.tone(587.33, 0.09, 'sine', 0.1, 0);
    this.tone(880, 0.14, 'triangle', 0.08, 0.06);
  }

  tick() {
    this.tone(780, 0.04, 'sine', 0.06);
  }

  reveal() {
    // 五聲音階揭曉音效
    [392, 440, 523.25, 659.25].forEach((f, i) => {
      this.tone(f, 0.18, 'triangle', 0.11, i * 0.07);
    });
  }

  win() {
    // 喜慶五聲凱旋和弦
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone(f, 0.28, 'triangle', 0.13, i * 0.08);
    });
  }
}

export const soundFX = new SoundFX();

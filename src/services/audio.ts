class AudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private ambientTimer: number | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted && this.ambientTimer) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
  }

  public isMuted() {
    return this.muted;
  }

  public unlock() {
    this.ensureContext();
  }

  public startAmbience(isNightFn: () => boolean, nearWaterFn: () => boolean) {
    if (this.ambientTimer) return;
    this.ambientTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      if (nearWaterFn()) {
        this.playWaterRipple();
      } else if (isNightFn()) {
        if (Math.random() < 0.45) this.playCricketChirp();
      } else {
        if (Math.random() < 0.5) this.playBirdChirp();
      }
    }, 3400);
  }

  public stopAmbience() {
    if (this.ambientTimer) {
      window.clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
  }

  private playTone(freq: number, endFreq: number, duration: number, type: OscillatorType, gainPeak: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playBirdChirp() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const base = 1350 + Math.random() * 550;
    this.playTone(base, base + 420, 0.09, 'sine', 0.025);
    setTimeout(() => this.playTone(base + 220, base + 650, 0.08, 'sine', 0.02), 110);
  }

  public playCricketChirp() {
    this.playTone(3200, 3100, 0.06, 'triangle', 0.014);
    setTimeout(() => this.playTone(3250, 3150, 0.06, 'triangle', 0.012), 90);
  }

  public playWaterRipple() {
    this.playTone(360 + Math.random() * 140, 520, 0.22, 'sine', 0.015);
  }

  public playChop() {
    this.playTone(170, 65, 0.14, 'triangle', 0.14);
    setTimeout(() => this.playTone(110, 55, 0.09, 'sawtooth', 0.06), 25);
  }

  public playHoe() {
    this.playTone(210, 95, 0.11, 'square', 0.06);
  }

  public playPlant() {
    this.playTone(420, 660, 0.12, 'sine', 0.07);
  }

  public playWater() {
    this.playTone(480, 290, 0.16, 'sine', 0.06);
    setTimeout(() => this.playTone(620, 420, 0.14, 'sine', 0.045), 60);
  }

  public playHarvest() {
    this.playTone(523, 659, 0.12, 'sine', 0.09);
    setTimeout(() => this.playTone(659, 784, 0.14, 'sine', 0.09), 90);
  }

  public playCoin() {
    this.playTone(987, 1318, 0.1, 'sine', 0.08);
    setTimeout(() => this.playTone(1318, 1568, 0.15, 'sine', 0.07), 70);
  }

  public playEat() {
    this.playTone(310, 440, 0.1, 'triangle', 0.08);
    setTimeout(() => this.playTone(380, 520, 0.12, 'triangle', 0.07), 90);
  }

  public playLevelUp() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, f * 1.03, 0.22, 'triangle', 0.09), idx * 95);
    });
  }

  public playSleep() {
    this.playTone(392, 261, 0.45, 'sine', 0.08);
  }

  public playStep() {
    this.playTone(145, 90, 0.045, 'sine', 0.02);
  }
}

export const audioEngine = new AudioEngine();

export function speakEnglishWord(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = 0.92;
    utter.pitch = 1.02;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis restrictions
  }
}

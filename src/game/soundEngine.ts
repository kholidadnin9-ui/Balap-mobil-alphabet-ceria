export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private soundEnabled = true;
  private musicEnabled = true;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private starCombo = 0;
  private lastStarTime = 0;
  private lastBoingTime = 0;
  private unlocked = false;

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.soundEnabled ? 0.55 : 0;
      this.masterGain.connect(this.ctx.destination);

      // Gentle purring engine oscillators
      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineGain = this.ctx.createGain();

      this.engineOsc1.type = 'triangle';
      this.engineOsc2.type = 'sine';
      this.engineOsc1.frequency.value = 68;
      this.engineOsc2.frequency.value = 136;

      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 260;
      this.engineFilter.Q.value = 1.2;

      this.engineGain.gain.value = 0.0;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.engineOsc1.start();
      this.engineOsc2.start();

      this.unlocked = true;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.musicEnabled && this.soundEnabled) {
        this.startMusic();
      }
    } catch {
      // Ignore audio failures on restricted browsers
    }
  }

  public setSoundEnabled(enabled: boolean): void {
    this.soundEnabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.55 : 0, this.ctx.currentTime, 0.04);
    }
    if (enabled && this.musicEnabled && this.unlocked) {
      this.startMusic();
    } else if (!enabled) {
      this.stopMusic();
    }
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (enabled && this.soundEnabled && this.unlocked) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
  }

  public updateEngine(speedRatio: number, isRacing: boolean, isBoosting: boolean): void {
    if (!this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineGain || !this.engineFilter) return;
    const now = this.ctx.currentTime;
    if (!isRacing || !this.soundEnabled) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    const clamped = Math.max(0, Math.min(1.45, speedRatio));
    const baseFreq = 62 + clamped * 92 + (isBoosting ? 28 : 0);
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(220 + clamped * 420 + (isBoosting ? 240 : 0), now, 0.08);
    this.engineGain.gain.setTargetAtTime(0.055 + clamped * 0.055, now, 0.08);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    freqEnd?: number
  ): void {
    if (!this.ctx || !this.masterGain || !this.soundEnabled) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  public playClick(): void {
    this.unlock();
    this.playTone(580, 0.08, 'sine', 0.14, 0, 780);
  }

  public playHorn(): void {
    this.unlock();
    // Cute cartoon "Tin-Tin!" major third double honk
    this.playTone(493.88, 0.12, 'triangle', 0.18, 0, 520);
    this.playTone(622.25, 0.12, 'triangle', 0.12, 0, 650);
    this.playTone(523.25, 0.21, 'triangle', 0.2, 0.14, 540);
    this.playTone(659.25, 0.21, 'triangle', 0.14, 0.14, 675);
  }

  public playStar(): void {
    if (!this.ctx || !this.soundEnabled) return;
    const now = performance.now();
    if (now - this.lastStarTime < 1400) {
      this.starCombo = Math.min(7, this.starCombo + 1);
    } else {
      this.starCombo = 0;
    }
    this.lastStarTime = now;
    // Bright C-major pentatonic glockenspiel scale
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const root = scale[this.starCombo % scale.length];
    this.playTone(root, 0.22, 'sine', 0.2, 0);
    this.playTone(root * 2, 0.16, 'sine', 0.08, 0.03);
  }

  public playBoost(): void {
    this.unlock();
    // Sparkly rising chord + smooth whoosh
    this.playTone(330, 0.36, 'triangle', 0.16, 0, 660);
    this.playTone(495, 0.36, 'sine', 0.14, 0.04, 990);
    this.playTone(660, 0.42, 'sine', 0.14, 0.09, 1320);
  }

  public playBoing(): void {
    const now = performance.now();
    if (now - this.lastBoingTime < 280) return;
    this.lastBoingTime = now;
    this.playTone(170, 0.16, 'sine', 0.16, 0, 320);
    this.playTone(280, 0.14, 'triangle', 0.08, 0.05, 190);
  }

  public playCountdown(isGo: boolean): void {
    this.unlock();
    if (isGo) {
      this.playTone(523.25, 0.32, 'triangle', 0.22, 0);
      this.playTone(659.25, 0.32, 'triangle', 0.18, 0.04);
      this.playTone(783.99, 0.4, 'sine', 0.22, 0.08);
      this.playTone(1046.5, 0.48, 'sine', 0.18, 0.11);
    } else {
      this.playTone(440, 0.22, 'triangle', 0.18, 0);
      this.playTone(880, 0.16, 'sine', 0.07, 0.02);
    }
  }

  public playLap(isFinalLap: boolean): void {
    const notes = isFinalLap ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    notes.forEach((f, i) => {
      this.playTone(f, 0.24, 'triangle', 0.18, i * 0.08);
    });
  }

  public playVictory(): void {
    // Sunny cheerful Disney-style brass/marimba fanfare
    const melody: Array<[number, number, number]> = [
      [523.25, 0.0, 0.16],
      [659.25, 0.13, 0.16],
      [783.99, 0.26, 0.16],
      [1046.5, 0.4, 0.38],
      [880.0, 0.62, 0.15],
      [1046.5, 0.78, 0.65],
    ];
    for (const [f, d, dur] of melody) {
      this.playTone(f, dur, 'triangle', 0.2, d);
      this.playTone(f * 0.5, dur, 'sine', 0.1, d);
    }
    // Sparkle harmony on final note
    this.playTone(1318.51, 0.65, 'sine', 0.12, 0.78);
    this.playTone(1567.98, 0.65, 'sine', 0.09, 0.8);
  }

  public startMusic(): void {
    if (this.musicTimer !== null || !this.ctx || !this.soundEnabled || !this.musicEnabled) return;
    // Playful sunny major marimba loop (C - G - Am - F feel)
    const melody = [
      523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 0,
      392.0, 493.88, 587.33, 783.99, 659.25, 587.33, 493.88, 0,
      440.0, 523.25, 659.25, 880.0, 783.99, 659.25, 523.25, 0,
      349.23, 440.0, 523.25, 659.25, 587.33, 523.25, 587.33, 0,
    ];
    const bass = [
      130.81, 0, 196.0, 0, 130.81, 0, 196.0, 0,
      196.0, 0, 146.83, 0, 196.0, 0, 146.83, 0,
      220.0, 0, 164.81, 0, 220.0, 0, 164.81, 0,
      174.61, 0, 130.81, 0, 196.0, 0, 146.83, 0,
    ];
    this.musicTimer = window.setInterval(() => {
      if (!this.soundEnabled || !this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const idx = this.musicStep % melody.length;
      const m = melody[idx];
      const b = bass[idx];
      if (m > 0) {
        this.playTone(m, 0.2, 'sine', 0.042, 0);
        this.playTone(m * 2, 0.1, 'sine', 0.014, 0);
      }
      if (b > 0) {
        this.playTone(b, 0.26, 'triangle', 0.038, 0);
      }
      this.musicStep++;
    }, 240);
  }

  public stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public dispose(): void {
    this.stopMusic();
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.unlocked = false;
  }
}

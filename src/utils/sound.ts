class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainLevel = 0.08,
    delay = 0,
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playCardSnap(): void {
    this.playTone(340, 0.09, 'triangle', 0.09);
    this.playTone(520, 0.07, 'sine', 0.05, 0.03);
  }

  public playDraw(): void {
    this.playTone(220, 0.08, 'sine', 0.06);
    this.playTone(280, 0.09, 'triangle', 0.05, 0.04);
  }

  public playPower(): void {
    this.playTone(440, 0.14, 'triangle', 0.08);
    this.playTone(660, 0.18, 'sine', 0.08, 0.07);
  }

  public playMagic(): void {
    this.playTone(523.25, 0.16, 'triangle', 0.1);
    this.playTone(659.25, 0.16, 'triangle', 0.1, 0.08);
    this.playTone(783.99, 0.24, 'sine', 0.11, 0.16);
    this.playTone(1046.5, 0.35, 'sine', 0.1, 0.24);
  }

  public playPenalty(): void {
    this.playTone(240, 0.16, 'sawtooth', 0.06);
    this.playTone(175, 0.24, 'sawtooth', 0.06, 0.12);
  }

  public playWin(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.32, 'triangle', 0.09, idx * 0.09);
    });
  }
}

export const soundEngine = new SoundEngine();

import { Injectable, signal } from '@angular/core';

const SOUND_MUTE_STORAGE_KEY = 'pg_timer_sound_muted';

@Injectable({ providedIn: 'root' })
export class TimerSoundService {
  readonly muted = signal<boolean>(this.readInitialMuted());

  private lastPlayedRoundKey: string | null = null;
  private audioCtx: AudioContext | null = null;

  toggleMute(): void {
    const next = !this.muted();
    this.muted.set(next);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SOUND_MUTE_STORAGE_KEY, next ? '1' : '0');
    }
    if (!next) {
      this.playPreviewPing();
    }
  }

  /**
   * Suona il gong triplo di fine turno una sola volta per evento+turno quando scade.
   */
  playRoundEndGongOnce(roundKey: string): void {
    if (this.lastPlayedRoundKey === roundKey) return;
    this.lastPlayedRoundKey = roundKey;

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([180, 90, 180, 90, 320]);
      } catch {
        // Vibrazione non supportata o bloccata dal browser
      }
    }

    if (this.muted()) return;
    this.playGongSequence();
  }

  resetPlayedKey(): void {
    this.lastPlayedRoundKey = null;
  }

  playPreviewPing(): void {
    if (this.muted()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.scheduleTone(ctx, 523.25, now, 0.32, 0.14);
  }

  private playGongSequence(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Accordo/gong da sala: tre colpi netti a bassa frequenza + armonica metallica
    const strikes = [0, 0.45, 0.9];
    for (const offset of strikes) {
      this.scheduleTone(ctx, 220, now + offset, 0.55, 0.24);
      this.scheduleTone(ctx, 440, now + offset, 0.45, 0.12);
      this.scheduleTone(ctx, 659.25, now + offset, 0.35, 0.08);
    }
  }

  private scheduleTone(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    durationSec: number,
    peakGain: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!this.audioCtx) {
      this.audioCtx = new Ctor();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => undefined);
    }
    return this.audioCtx;
  }

  private readInitialMuted(): boolean {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(SOUND_MUTE_STORAGE_KEY) === '1';
  }
}

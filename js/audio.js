/**
 * Kaleido Bobbin — Procedural Web Audio Sound Engine (Phase 20)
 *
 * Zero-asset synthesized chimes, clicks, and harmonic chords using Web Audio API.
 * Gracefully handles browser autoplay policies and supports mute toggling.
 */
(function (global) {
  "use strict";

  const KB = (global.KaleidoBobbin = global.KaleidoBobbin || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    _ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    _tone(freq, duration, type = "sine", gainPeak = 0.12, delay = 0) {
      const ctx = this._ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playPlace() {
      this._tone(523.25, 0.14, "triangle", 0.11, 0);
      this._tone(659.25, 0.16, "sine", 0.08, 0.04);
    }

    playRotate() {
      this._tone(392.0, 0.06, "triangle", 0.06, 0);
    }

    playError() {
      this._tone(164.81, 0.18, "sawtooth", 0.07, 0);
    }

    playVictory() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        this._tone(n, 0.36, "sine", 0.1, idx * 0.09);
      });
    }

    playFailure() {
      const notes = [329.63, 293.66, 246.94];
      notes.forEach((n, idx) => {
        this._tone(n, 0.28, "triangle", 0.08, idx * 0.11);
      });
    }
  }

  KB.SoundEngine = SoundEngine;
})(window);

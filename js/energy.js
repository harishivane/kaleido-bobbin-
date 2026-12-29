/**
 * Kaleido Bobbin — Spool Energy System (Phase 9)
 *
 * Responsibilities:
 * - Track remaining spool energy (0..max)
 * - Deduct energy during bobbin adjustments (place, rotate, move, recolor)
 * - Prevent adjustments when energy is exhausted
 * - Provide percentage, low/exhausted state, and blocked-action feedback
 */
(function (global) {
  "use strict";

  const KB = (global.KaleidoBobbin = global.KaleidoBobbin || {});
  const { Config } = KB;

  class SpoolEnergySystem {
    constructor() {
      const cfg = Config.spoolEnergy;
      this.max = cfg.max;
      this.current = cfg.max;
      this.exhausted = false;
      this.lastBlockedReason = null;
      this.flashTimer = 0;
    }

    reset() {
      this.current = this.max;
      this.exhausted = false;
      this.lastBlockedReason = null;
      this.flashTimer = 0;
    }

    canAfford(cost = 1) {
      return !this.exhausted && this.current >= cost;
    }

    consume(cost, actionLabel = "adjust") {
      if (this.exhausted || this.current < cost) {
        this.exhausted = this.current <= 0;
        this.lastBlockedReason = `Spool energy exhausted — cannot ${actionLabel} (press R to rewind)`;
        this.flashTimer = 0.65;
        return false;
      }

      this.current = Math.max(0, this.current - cost);
      this.exhausted = this.current <= 0.001;
      if (this.exhausted) {
        this.current = 0;
      }
      this.lastBlockedReason = null;
      return true;
    }

    consumeContinuous(ratePerSec, dt, actionLabel = "move") {
      return this.consume(ratePerSec * dt, actionLabel);
    }

    update(dt) {
      if (this.flashTimer > 0) {
        this.flashTimer = Math.max(0, this.flashTimer - dt);
      }
    }

    getPercent() {
      return Math.round((this.current / this.max) * 100);
    }

    isLow() {
      return this.current <= Config.spoolEnergy.lowThreshold && !this.exhausted;
    }

    getSummary() {
      return {
        current: Math.ceil(this.current),
        max: this.max,
        percent: this.getPercent(),
        low: this.isLow(),
        exhausted: this.exhausted,
        blockedReason: this.lastBlockedReason,
        flashing: this.flashTimer > 0,
      };
    }
  }

  KB.SpoolEnergySystem = SpoolEnergySystem;
})(window);

/**
 * Kaleido Bobbin — Wind-Driven Moment & Rotational Physics (Phase 8)
 *
 * Responsibilities:
 * - Simulate directional wind with gentle sinusoidal gusts
 * - Compute rotational moment (torque = r × F) and translational drift on bobbins
 * - Apply angular velocity and damped rotational forces
 * - Maintain ambient wind streaks for clear visual wind-direction feedback
 */
(function (global) {
  "use strict";

  const KB = (global.KaleidoBobbin = global.KaleidoBobbin || {});
  const { Config } = KB;

  function normalizeAngle(rad) {
    const twoPi = Math.PI * 2;
    let a = rad % twoPi;
    if (a < 0) a += twoPi;
    return a;
  }

  class WindSystem {
    constructor() {
      const cfg = Config.wind;
      this.enabled = cfg.enabledByDefault;
      this.angle = cfg.baseAngle;
      this.targetAngle = cfg.baseAngle;
      this.baseStrength = cfg.baseStrength;
      this.effectiveStrength = cfg.baseStrength;
      this.gustPhase = 0;
      this.tidePhase = "FLOOD"; // "FLOOD" | "EBB"
      this.tideTimer = cfg.floodDuration;
      this.streaks = this._createStreaks(cfg.streakCount);
      this.lastMaxTorque = 0;
    }

    reset() {
      const cfg = Config.wind;
      this.enabled = cfg.enabledByDefault;
      this.angle = cfg.baseAngle;
      this.targetAngle = cfg.baseAngle;
      this.baseStrength = cfg.baseStrength;
      this.effectiveStrength = cfg.baseStrength;
      this.gustPhase = 0;
      this.tidePhase = "FLOOD";
      this.tideTimer = cfg.floodDuration;
      this.lastMaxTorque = 0;
    }

    toggle() {
      this.enabled = !this.enabled;
      return this.enabled;
    }

    rotateDirection(deltaRad) {
      this.targetAngle += deltaRad;
      return this.targetAngle;
    }

    cycleStrength() {
      const levels = [0.25, 0.55, 0.85, 1.0];
      const idx = levels.findIndex((v) => Math.abs(v - this.baseStrength) < 0.08);
      this.baseStrength = levels[(idx + 1) % levels.length];
      return this.baseStrength;
    }

    getDirectionDegrees() {
      return Math.round((normalizeAngle(this.angle) * 180) / Math.PI) % 360;
    }

    getWindVector() {
      const s = this.enabled ? this.effectiveStrength : 0;
      return {
        x: Math.cos(this.angle) * s,
        y: Math.sin(this.angle) * s,
        angle: this.angle,
        strength: s,
      };
    }

    /**
     * Compute rotational moment (torque) exerted by the wind on a bobbin.
     * Combines aerodynamic vane alignment torque with positional lever-arm moment.
     */
    computeTorque(bobbin) {
      if (!this.enabled || !bobbin || !bobbin.canRotate) return 0;
      const cfg = Config.wind;
      const angleDiff = this.angle - bobbin.rotation;

      // Vane-like alignment moment: sin(windAngle - bobbinRotation)
      const vaneTorque = Math.sin(angleDiff) * this.effectiveStrength * cfg.torqueFactor;

      // Lever-arm moment from bobbin's offset relative to center (r × F)
      const wx = Math.cos(this.angle) * this.effectiveStrength;
      const wy = Math.sin(this.angle) * this.effectiveStrength;
      const normR = 1 / Math.max(1, Config.world.arenaRadius);
      const leverTorque = (bobbin.x * wy - bobbin.y * wx) * normR * 0.45;

      return vaneTorque + leverTorque;
    }

    /**
     * Advance wind gusts, streaks, and apply rotational & drift physics to placed bobbins.
     */
    update(dt, bobbinSystem) {
      const cfg = Config.wind;

      // Advance Ebb / Flood tidal intervals and reverse wind direction on transition
      if (this.enabled) {
        this.tideTimer -= dt;
        if (this.tideTimer <= 0) {
          if (this.tidePhase === "FLOOD") {
            this.tidePhase = "EBB";
            this.tideTimer = cfg.ebbDuration;
          } else {
            this.tidePhase = "FLOOD";
            this.tideTimer = cfg.floodDuration;
          }
          // Reverse wind direction by 180 degrees
          this.targetAngle += Math.PI;
        }
      }

      // Smoothly ease wind direction toward targetAngle
      const dirDiff = this.targetAngle - this.angle;
      this.angle += dirDiff * Math.min(1, dt * 4.5);

      // Sinusoidal gust modulation scaled by Flood vs Ebb interval
      this.gustPhase += dt * cfg.gustFrequency;
      const gust = Math.sin(this.gustPhase) * cfg.gustAmplitude;
      const tideScale = this.tidePhase === "FLOOD" ? cfg.floodStrengthScale : cfg.ebbStrengthScale;
      this.effectiveStrength = Math.max(0.05, Math.min(1.4, (this.baseStrength + gust) * tideScale));

      // Update ambient wind streaks
      const speedMult = this.enabled ? 90 + this.effectiveStrength * 140 : 18;
      const vx = Math.cos(this.angle) * speedMult;
      const vy = Math.sin(this.angle) * speedMult;
      const bound = Config.roseWindow.frameOuter + 60;

      for (let i = 0; i < this.streaks.length; i++) {
        const s = this.streaks[i];
        s.x += vx * s.speedFactor * dt;
        s.y += vy * s.speedFactor * dt;
        if (s.x > bound || s.x < -bound || s.y > bound || s.y < -bound) {
          // Respawn on the upwind edge
          const perpX = -Math.sin(this.angle);
          const perpY = Math.cos(this.angle);
          const spread = (Math.random() - 0.5) * bound * 1.9;
          s.x = -Math.cos(this.angle) * bound + perpX * spread;
          s.y = -Math.sin(this.angle) * bound + perpY * spread;
        }
      }

      this.lastMaxTorque = 0;
      if (!this.enabled || !bobbinSystem) return;

      const list = bobbinSystem.placedBobbins;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        // Skip bobbin currently being dragged by the user
        if (bobbinSystem.draggingBobbinId === b.id) continue;

        const torque = this.computeTorque(b);
        if (Math.abs(torque) > Math.abs(this.lastMaxTorque)) {
          this.lastMaxTorque = torque;
        }

        // Apply rotational force (damped angular impulse)
        // Pinned bobbins on panes resist strongly; free bobbins rotate more freely
        const resistance = b.placedPaneId ? 0.22 : 1.0;
        b.targetRotation += torque * resistance * dt;

        // Dynamic translational wind drift (free bobbins drift, pinned bobbins sway subtly)
        const driftScale = b.placedPaneId ? 0.12 : 1.0;
        const drift = cfg.driftSpeed * this.effectiveStrength * driftScale * dt;
        const nextX = b.x + Math.cos(this.angle) * drift;
        const nextY = b.y + Math.sin(this.angle) * drift;
        const clamped = bobbinSystem.clampToBounds(nextX, nextY);
        b.x = clamped.x;
        b.y = clamped.y;
        bobbinSystem.syncTwin(b);
      }
    }

    _createStreaks(count) {
      const bound = Config.roseWindow.frameOuter + 40;
      const streaks = [];
      for (let i = 0; i < count; i++) {
        streaks.push({
          x: (Math.random() - 0.5) * bound * 2,
          y: (Math.random() - 0.5) * bound * 2,
          length: 18 + (i % 4) * 10,
          speedFactor: 0.75 + (i % 5) * 0.14,
          alpha: 0.12 + (i % 3) * 0.08,
        });
      }
      return streaks;
    }

    getSummary() {
      return {
        enabled: this.enabled,
        angleDeg: this.getDirectionDegrees(),
        strengthPct: Math.round(this.effectiveStrength * 100),
        maxTorque: Number(this.lastMaxTorque.toFixed(2)),
        tidePhase: this.tidePhase,
        tideRemaining: Math.max(0, Math.ceil(this.tideTimer)),
      };
    }
  }

  KB.WindSystem = WindSystem;
})(window);

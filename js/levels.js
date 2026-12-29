/**
 * Kaleido Bobbin — Guided Starter Puzzle & Level Progression (Phase 10)
 *
 * Responsibilities:
 * - Define progressive symmetry challenges:
 *     Level 1: Guided Starter (Inner Collar · 4 slots, calm wind)
 *     Level 2: Symmetry Challenge (Collar + Gothic Lancets · 12 slots, light wind)
 *     Level 3: Full Rose Window (All 4 rings · 19 slots, full wind)
 * - Configure active puzzle rings & starter guidance tips
 * - Advance through levels cleanly upon symmetry completion
 */
(function (global) {
  "use strict";

  const KB = (global.KaleidoBobbin = global.KaleidoBobbin || {});

  const LEVELS = Object.freeze([
    Object.freeze({
      number: 1,
      id: "starter-collar",
      title: "Guided Starter",
      subtitle: "Inner Collar Symmetry",
      activeRings: Object.freeze(["inner"]),
      windEnabled: false,
      windStrength: 0.25,
      guideTip:
        "Starter: Press 1 (Petal) · Match the left Pattern Side · Click or press Space on the 4 Inner Collar slots",
    }),
    Object.freeze({
      number: 2,
      id: "symmetry-lancets",
      title: "Lancet Challenge",
      subtitle: "Collar & Gothic Lancets",
      activeRings: Object.freeze(["inner", "lancet"]),
      windEnabled: true,
      windStrength: 0.4,
      guideTip:
        "Challenge 2: Light wind applies rotational moment · Use Q/E to align Lancets (2) & Petals (1)",
    }),
    Object.freeze({
      number: 3,
      id: "cathedral-rose",
      title: "Full Rose Window",
      subtitle: "All 4 Symmetry Rings",
      activeRings: Object.freeze(["inner", "lancet", "medallion", "crown"]),
      windEnabled: true,
      windStrength: 0.55,
      guideTip:
        "Mastery: Complete all 19 slots across Collar, Lancets, Medallions & Outer Kites",
    }),
  ]);

  class LevelManager {
    constructor() {
      this.index = 0;
    }

    getCurrentLevel() {
      return LEVELS[this.index] || LEVELS[0];
    }

    hasNextLevel() {
      return this.index < LEVELS.length - 1;
    }

    advanceLevel() {
      if (this.hasNextLevel()) {
        this.index += 1;
        return true;
      }
      return false;
    }

    resetToFirst() {
      this.index = 0;
    }

    isRingActive(ringId) {
      return this.getCurrentLevel().activeRings.includes(ringId);
    }

    /**
     * Pre-light target panes outside the current level's activeRings so the player
     * focuses only on the current challenge's symmetry slots.
     */
    applyToRoseWindow(roseWindow) {
      if (!roseWindow) return;
      const active = new Set(this.getCurrentLevel().activeRings);
      for (let i = 0; i < roseWindow.panes.length; i++) {
        const p = roseWindow.panes[i];
        if (p.role === "target") {
          p.currentColorId = active.has(p.ring) ? null : p.targetColorId;
        }
      }
    }
  }

  KB.Levels = LEVELS;
  KB.LevelManager = LevelManager;
})(window);

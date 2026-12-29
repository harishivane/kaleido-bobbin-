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
      segments: 8,
      activeRings: Object.freeze(["inner", "lancet"]),
      misalignedSeed: 2,
      windEnabled: true,
      windStrength: 0.4,
      guideTip:
        "Challenge 2: Light wind + 2 misaligned bobbins · Reposition & rotate (Q/E) to align",
    }),
    Object.freeze({
      number: 3,
      id: "cathedral-rose",
      title: "Full Rose Window",
      subtitle: "All 4 Symmetry Rings",
      segments: 8,
      activeRings: Object.freeze(["inner", "lancet", "medallion", "crown"]),
      misalignedSeed: 3,
      windEnabled: true,
      windStrength: 0.55,
      guideTip:
        "Challenge 3: 4 symmetry axes · Reposition misaligned bobbins & complete all 19 slots",
    }),
    Object.freeze({
      number: 4,
      id: "dodeca-axes",
      title: "12-Fold Multi-Axis",
      subtitle: "6 Symmetry Axes · Master",
      segments: 12,
      activeRings: Object.freeze(["inner", "lancet", "medallion", "crown"]),
      misalignedSeed: 4,
      windEnabled: true,
      windStrength: 0.65,
      swirlStrength: 0.35,
      windVariability: 0.18,
      guideTip:
        "Challenge 4: 6 symmetry axes (12-fold) · Counteract shifting wind & reversing currents",
    }),
    Object.freeze({
      number: 5,
      id: "tempest-vortex",
      title: "Tempest Vortex",
      subtitle: "Reversing Currents · Grandmaster",
      segments: 12,
      activeRings: Object.freeze(["inner", "lancet", "medallion", "crown"]),
      misalignedSeed: 6,
      windEnabled: true,
      windStrength: 0.85,
      swirlStrength: 0.65,
      windVariability: 0.35,
      guideTip:
        "Challenge 5: Strong changing wind + reversing currents · Master precision under pressure",
    }),
    Object.freeze({
      number: 6,
      id: "grand-kaleidoscope",
      title: "Grand Kaleidoscope",
      subtitle: "Multi-Node · Apex Challenge",
      segments: 12,
      activeRings: Object.freeze(["inner", "lancet", "medallion", "crown"]),
      misalignedSeed: 8,
      windEnabled: true,
      windStrength: 0.95,
      swirlStrength: 0.8,
      windVariability: 0.42,
      guideTip:
        "Apex Level 6: Multiple active multi-node bobbins, 6 symmetry axes & reversing vortex",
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

    /**
     * Spawn pre-placed misaligned bobbins on target slots so the player must
     * accurately reposition and rotate them to validate symmetry.
     */
    seedMisalignedBobbins(roseWindow, bobbinSystem) {
      const lvl = this.getCurrentLevel();
      const count = lvl.misalignedSeed || 0;
      if (!roseWindow || !bobbinSystem || count <= 0) return;

      const active = new Set(lvl.activeRings);
      const candidates = roseWindow.panes.filter(
        (p) => p.role === "target" && active.has(p.ring)
      );

      for (let i = 0; i < count && i < candidates.length; i++) {
        const pane = candidates[(i * 3) % candidates.length];
        const shapeId =
          pane.ring === "crown" && lvl.number >= 6
            ? "starwheel"
            : pane.shape === "circle"
              ? "medallion"
              : pane.shape;
        const offsetAngle = (i % 2 === 0 ? 1 : -1) * (Math.PI / 3); // 60 deg off
        const dx = (i % 2 === 0 ? 1 : -1) * 18;
        const dy = (i % 3 === 0 ? -16 : 16);

        const b = new KB.Bobbin({
          id: `seed-misaligned-${i}`,
          shapeId,
          colorId: pane.targetColorId,
          x: pane.center.x + dx,
          y: pane.center.y + dy,
          rotation: pane.center.angle + offsetAngle,
          mirrored: false,
          placedPaneId: null,
        });
        bobbinSystem.placedBobbins.push(b);
      }
    }
  }

  KB.Levels = LEVELS;
  KB.LevelManager = LevelManager;
})(window);

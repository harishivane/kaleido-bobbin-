/**
 * Kaleido Bobbin — Symmetry Validation & Pattern Matching (Phase 6)
 *
 * Responsibilities:
 * - Detect matching shared positions on target puzzle slots
 * - Identify incorrect alignments (rotation offset, wrong shape, wrong color, off-slot)
 * - Highlight matched symmetry pairs & completed puzzle zones
 * - Compute live score and validate full symmetry completion
 */
(function (global) {
  "use strict";

  const KB = (global.KaleidoBobbin = global.KaleidoBobbin || {});
  const { Config } = KB;

  const ANGLE_TOLERANCE = 0.22; // ~12.5 degrees requiring accurate alignment

  function wrapAngleSigned(rad) {
    let a = (rad + Math.PI) % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a - Math.PI;
  }

  function expectedShapeForPane(pane) {
    if (!pane) return "petal";
    if (pane.shape === "circle") return "medallion";
    return pane.shape;
  }

  /**
   * Shortest angular error (radians, signed) considering each shape's rotational symmetry period.
   */
  function angularErrorForShape(bobbin, expectedAngle) {
    const rawDiff = wrapAngleSigned(expectedAngle - bobbin.targetRotation);
    let period = Math.PI * 2;

    if (bobbin.shapeId === "medallion") {
      period = Math.PI / 4; // 8-fold scalloped symmetry
    } else if (bobbin.shapeId === "quatrefoil") {
      period = Math.PI / 2; // 4-fold symmetry
    } else if (bobbin.shapeId === "kite") {
      period = Math.PI; // 2-fold symmetric ends
    }

    const half = period / 2;
    let mod = (rawDiff + half) % period;
    if (mod < 0) mod += period;
    return mod - half;
  }

  class SymmetryValidator {
    constructor() {
      this.lastReport = this._emptyReport();
    }

    _emptyReport() {
      return {
        totalTargets: 0,
        filledTargets: 0,
        matchedCount: 0,
        misalignedCount: 0,
        mismatchCount: 0,
        emptyCount: 0,
        offSlotCount: 0,
        percent: 0,
        score: 0,
        completedZones: [],
        allZonesComplete: false,
        complete: false,
        slots: [],
        slotByPaneId: new Map(),
        bobbinStatusById: new Map(),
        matchedPairs: [],
        unpairedBobbins: [],
      };
    }

    /**
     * Evaluate the entire rose window against currently placed shared bobbins.
     */
    validate(roseWindow, bobbinSystem, activeRings = null) {
      if (!roseWindow || !bobbinSystem) {
        this.lastReport = this._emptyReport();
        return this.lastReport;
      }

      const placed = bobbinSystem.placedBobbins;
      const ringSet = activeRings ? new Set(activeRings) : null;
      const targetPanes = roseWindow.panes.filter(
        (p) => p.role === "target" && (!ringSet || ringSet.has(p.ring))
      );
      const usedBobbinIds = new Set();

      const slots = [];
      const slotByPaneId = new Map();
      const bobbinStatusById = new Map();
      const matchedPairs = [];

      let matchedCount = 0;
      let misalignedCount = 0;
      let mismatchCount = 0;
      let emptyCount = 0;
      let filledTargets = 0;

      // Track zone stats for completion bonuses
      const zoneTotals = new Map();
      const zoneMatches = new Map();
      (Config.puzzleZones || []).forEach((z) => {
        zoneTotals.set(z.id, 0);
        zoneMatches.set(z.id, 0);
      });

      for (let i = 0; i < targetPanes.length; i++) {
        const pane = targetPanes[i];
        zoneTotals.set(pane.ring, (zoneTotals.get(pane.ring) || 0) + 1);

        // Find bobbin seated on this target pane (exact pane link or nearest within snap threshold)
        let bobbin = placed.find((b) => b.placedPaneId === pane.id) || null;
        if (!bobbin) {
          let bestDist = Config.bobbinSystem.snapDistance * 1.15;
          for (let j = 0; j < placed.length; j++) {
            const candidate = placed[j];
            if (usedBobbinIds.has(candidate.id)) continue;
            const d = Math.hypot(candidate.x - pane.center.x, candidate.y - pane.center.y);
            if (d <= bestDist) {
              bestDist = d;
              bobbin = candidate;
            }
          }
        }

        const expectedShape = expectedShapeForPane(pane);
        const expectedColorId = pane.targetColorId;
        const expectedColor = roseWindow.getColorSpec(expectedColorId);
        const expectedAngle = pane.center.angle;
        const sourcePeer = roseWindow.getSymmetricPeers(pane)[0] || null;

        if (!bobbin) {
          emptyCount++;
          const slot = {
            paneId: pane.id,
            ring: pane.ring,
            status: "empty",
            bobbinId: null,
            sourcePaneId: sourcePeer ? sourcePeer.id : null,
            issues: [],
            hint: `Place ${expectedShape} (${expectedColor.name})`,
            angleError: 0,
          };
          slots.push(slot);
          slotByPaneId.set(pane.id, slot);
          continue;
        }

        usedBobbinIds.add(bobbin.id);
        filledTargets++;

        const shapeOk =
          bobbin.shapeId === expectedShape ||
          (expectedShape === "medallion" && bobbin.shapeId === "quatrefoil");
        const colorOk = bobbin.colorId === expectedColorId;
        const posDist = Math.hypot(bobbin.x - pane.center.x, bobbin.y - pane.center.y);
        const posOk = posDist <= Config.bobbinSystem.snapDistance * 0.55;
        const angleErr = angularErrorForShape(bobbin, expectedAngle);
        const angleOk = Math.abs(angleErr) <= ANGLE_TOLERANCE;

        const issues = [];
        if (!shapeOk) issues.push(`shape`);
        if (!colorOk) issues.push(`color`);
        if (!posOk) issues.push(`position`);
        if (!angleOk) issues.push(`rotation`);

        let status = "matched";
        let hint = "Aligned & symmetric";

        if (!shapeOk || !colorOk) {
          status = "mismatch";
          mismatchCount++;
          const parts = [];
          if (!shapeOk) parts.push(`needs ${expectedShape}`);
          if (!colorOk) parts.push(`needs ${expectedColor.name}`);
          hint = parts.join(" · ");
        } else if (!angleOk || !posOk) {
          status = "misaligned";
          misalignedCount++;
          if (!angleOk) {
            const deg = Math.round((angleErr * 180) / Math.PI);
            hint = `Rotate ${deg > 0 ? `+${deg}` : deg}° to align`;
          } else {
            hint = "Center onto slot socket";
          }
        } else {
          matchedCount++;
          zoneMatches.set(pane.ring, (zoneMatches.get(pane.ring) || 0) + 1);
          if (sourcePeer) {
            matchedPairs.push({
              targetPaneId: pane.id,
              sourcePaneId: sourcePeer.id,
              ring: pane.ring,
              colorId: expectedColorId,
              from: { x: sourcePeer.center.x, y: sourcePeer.center.y },
              to: { x: pane.center.x, y: pane.center.y },
            });
          }
        }

        const slot = {
          paneId: pane.id,
          ring: pane.ring,
          status,
          bobbinId: bobbin.id,
          sourcePaneId: sourcePeer ? sourcePeer.id : null,
          issues,
          hint,
          angleError: angleErr,
        };
        slots.push(slot);
        slotByPaneId.set(pane.id, slot);

        bobbinStatusById.set(bobbin.id, {
          status,
          paneId: pane.id,
          issues,
          hint,
          angleError: angleErr,
          expectedAngle,
        });

        // Mirror twin on the source half inherits validation status visually
        if (bobbin.pairedBobbinId) {
          bobbinStatusById.set(bobbin.pairedBobbinId, {
            status: status === "matched" ? "matched-source" : status,
            paneId: sourcePeer ? sourcePeer.id : null,
            issues,
            hint,
            angleError: -angleErr,
            expectedAngle: Math.PI - expectedAngle,
          });
        }
      }

      // Flag placed bobbins sitting outside target/source paired slots
      const unpairedBobbins = [];
      for (let i = 0; i < placed.length; i++) {
        const b = placed[i];
        if (bobbinStatusById.has(b.id)) continue;
        // Ignore template-side bobbins sitting directly on a matching source pane
        const pane = b.placedPaneId ? roseWindow.getPaneById(b.placedPaneId) : null;
        if (pane && pane.role === "source") {
          bobbinStatusById.set(b.id, {
            status: "template-echo",
            paneId: pane.id,
            issues: [],
            hint: "Template side echo",
            angleError: 0,
            expectedAngle: pane.center.angle,
          });
          continue;
        }
        unpairedBobbins.push(b.id);
        bobbinStatusById.set(b.id, {
          status: "unpaired",
          paneId: b.placedPaneId,
          issues: ["position"],
          hint: "Move onto a right-side puzzle slot",
          angleError: 0,
          expectedAngle: b.rotation,
        });
      }

      // Completed zones
      const completedZones = [];
      zoneTotals.forEach((total, zoneId) => {
        if (total > 0 && (zoneMatches.get(zoneId) || 0) === total) {
          completedZones.push(zoneId);
        }
      });

      const totalTargets = targetPanes.length;
      const allZonesComplete = totalTargets > 0 && matchedCount === totalTargets;
      const percent = totalTargets > 0 ? Math.round((matchedCount / totalTargets) * 100) : 0;

      // Score calculation: +100 per matched slot, +250 per completed zone, +500 full symmetry bonus
      const score =
        matchedCount * 100 +
        completedZones.length * 250 +
        (allZonesComplete ? 500 : 0);

      const report = {
        totalTargets,
        filledTargets,
        matchedCount,
        misalignedCount,
        mismatchCount,
        emptyCount,
        offSlotCount: unpairedBobbins.length,
        percent,
        score,
        completedZones,
        allZonesComplete,
        complete: allZonesComplete,
        slots,
        slotByPaneId,
        bobbinStatusById,
        matchedPairs,
        unpairedBobbins,
      };

      this.lastReport = report;
      return report;
    }

    /**
     * Quick check for how a single bobbin is currently aligned.
     */
    getBobbinStatus(bobbinId) {
      return this.lastReport.bobbinStatusById.get(bobbinId) || null;
    }

    getSlotStatus(paneId) {
      return this.lastReport.slotByPaneId.get(paneId) || null;
    }
  }

  KB.SymmetryValidator = SymmetryValidator;
})(window);

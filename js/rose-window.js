/**
 * Kaleido Bobbin — Stained Glass Rose Window & Puzzle Layout (Phase 2)
 *
 * Builds the procedural rose window architecture:
 * - Outer stone & brass frame metadata (beads, cabochons, inward cusps)
 * - Concentric glass pane rings using exact Path2D curves:
 *     1. Inner collar petals      ('inner')
 *     2. Split gothic lancets     ('lancet', left & right mirrored halves)
 *     3. Crown jewel medallions   ('medallion', centered on primary axes)
 *     4. Intermediate crown kites ('crown', tucked between medallions)
 * - Primary & secondary symmetry axes with rim finial positions
 * - Data-driven puzzle zones ('source' template vs 'target' fillable slots)
 */
(function (global) {
  "use strict";

  const KB = (global.KaleidoBobbin = global.KaleidoBobbin || {});
  const { Config } = KB;

  class RoseWindow {
    constructor(segments = Config.kaleido.segments) {
      this.segments = segments;
      this.panes = [];
      this.paneById = new Map();
      this.axes = [];
      this.border = {
        cusps: [],
        cabochons: [],
        pearls: [],
      };
      this.colorById = new Map(Config.stainedGlass.map((c) => [c.id, c]));
      this.build(segments);
    }

    /**
     * Rebuild all Path2D geometry, decorative border ornaments, axes, and puzzle slots.
     */
    build(segments = this.segments) {
      this.segments = segments;
      this.panes = [];
      this.paneById.clear();
      this.axes = [];

      const rw = Config.roseWindow;
      const step = (Math.PI * 2) / segments;
      // Rotate start so primary vertical axis divides Left (source) and Right (target)
      const baseOffset = -Math.PI / 2;

      const colorIds = Config.stainedGlass.map((c) => c.id);
      const half = segments / 2;

      const registerPane = (pane) => {
        pane.connectionPoints = this._buildPaneConnectionPoints(pane);
        this.panes.push(pane);
        this.paneById.set(pane.id, pane);
      };

      // Assign source vs target cleanly across the vertical center mirror axis:
      // Left half = pre-lit template pattern ('source'), Right half = puzzle slots ('target').
      const roleForAngle = (midAngle) => {
        const nx = Math.cos(midAngle);
        if (Math.abs(nx) < 0.015) {
          return "axis"; // Shared keystone medallion sitting directly on the mirror line
        }
        return nx < 0 ? "source" : "target";
      };

      // Compute mirrored sector key so left/right pairs across the vertical axis share a group
      const mirrorKeyForAngle = (ring, midAngle, subTag) => {
        const nx = Math.abs(Math.cos(midAngle)).toFixed(3);
        const ny = Math.sin(midAngle).toFixed(3);
        return `${ring}:${subTag}:${nx}:${ny}`;
      };

      for (let i = 0; i < segments; i++) {
        const a0 = baseOffset + i * step;
        const a1 = a0 + step;
        const mid = (a0 + a1) / 2;

        // Symmetric color index mirrored across the vertical axis
        const symIdx = i < half ? i : segments - 1 - i;

        // 1. Inner Collar Ring — scalloped petal panes around the bobbin oculus
        const innerColor = colorIds[(symIdx + 1) % colorIds.length];
        const innerPad = 0.048;
        const innerPath = this._buildPetalPath(
          rw.innerInner,
          rw.innerOuter,
          a0 + innerPad,
          a1 - innerPad,
          0.16
        );
        const innerRole = roleForAngle(mid);
        const innerCenterR = (rw.innerInner + rw.innerOuter) / 2;
        registerPane({
          id: `inner-${i}`,
          label: `Inner Petal ${i + 1}`,
          ring: "inner",
          sector: i,
          side: "center",
          role: innerRole,
          symmetryKey: mirrorKeyForAngle("inner", mid, "C"),
          targetColorId: innerColor,
          currentColorId: innerRole === "target" ? null : innerColor,
          path: innerPath,
          center: {
            x: Math.cos(mid) * innerCenterR,
            y: Math.sin(mid) * innerCenterR,
            r: innerCenterR,
            angle: mid,
          },
          shape: "petal",
          shapeRadius: 16,
        });

        // 2. Main Lancet Ring — two mirrored gothic lancets per sector (Left & Right)
        const lancetSides = [
          { tag: "L", start: a0 + 0.032, end: mid - 0.022, cOffset: 0 },
          { tag: "R", start: mid + 0.022, end: a1 - 0.032, cOffset: 3 },
        ];
        lancetSides.forEach((halfSpec, sideIdx) => {
          const lMid = (halfSpec.start + halfSpec.end) / 2;
          const mirrorSide = i < half ? sideIdx : 1 - sideIdx;
          const color =
            colorIds[(symIdx + (mirrorSide === 0 ? 0 : 2)) % colorIds.length];
          const path = this._buildLancetPath(
            rw.lancetInner,
            rw.lancetOuter,
            halfSpec.start,
            halfSpec.end
          );
          const role = roleForAngle(lMid);
          const cr = rw.lancetInner + (rw.lancetOuter - rw.lancetInner) * 0.48;
          registerPane({
            id: `lancet-${i}-${halfSpec.tag}`,
            label: `Lancet ${i + 1}${halfSpec.tag}`,
            ring: "lancet",
            sector: i,
            side: halfSpec.tag === "L" ? "left" : "right",
            role,
            symmetryKey: mirrorKeyForAngle(
              "lancet",
              lMid,
              sideIdx === 0 ? "S" : "S"
            ),
            targetColorId: color,
            currentColorId: role === "target" ? null : color,
            path,
            center: {
              x: Math.cos(lMid) * cr,
              y: Math.sin(lMid) * cr,
              r: cr,
              angle: lMid,
            },
            shape: "lancet",
            shapeRadius: 20,
          });
        });

        // 3. Crown Medallions — circular rose jewels centered on each sector axis (a0)
        const medR = (rw.crownInner + rw.crownOuter) / 2;
        const medSize = (rw.crownOuter - rw.crownInner) * 0.46;
        const medX = Math.cos(a0) * medR;
        const medY = Math.sin(a0) * medR;
        const medSymIdx = Math.min(i, (segments - i) % segments);
        const medColor = colorIds[(medSymIdx + 4) % colorIds.length];
        const medRole = roleForAngle(a0);
        const medPath = new Path2D();
        medPath.arc(medX, medY, medSize, 0, Math.PI * 2);

        registerPane({
          id: `medallion-${i}`,
          label: `Crown Medallion ${i + 1}`,
          ring: "medallion",
          sector: i,
          side: "axis",
          role: medRole,
          symmetryKey: mirrorKeyForAngle("medallion", a0, "M"),
          targetColorId: medColor,
          currentColorId: medRole === "target" ? null : medColor,
          path: medPath,
          center: { x: medX, y: medY, r: medR, angle: a0 },
          shape: "circle",
          shapeRadius: medSize,
        });

        // 4. Outer Crown Kites — diamond-arched filler glass between medallions
        const kiteColor = colorIds[(symIdx + 5) % colorIds.length];
        const kitePath = this._buildKitePath(
          rw.crownInner + 3,
          rw.crownOuter - 3,
          mid,
          step * 0.25
        );
        const kiteRole = roleForAngle(mid);
        registerPane({
          id: `crown-${i}`,
          label: `Outer Kite ${i + 1}`,
          ring: "crown",
          sector: i,
          side: "center",
          role: kiteRole,
          symmetryKey: mirrorKeyForAngle("crown", mid, "K"),
          targetColorId: kiteColor,
          currentColorId: kiteRole === "target" ? null : kiteColor,
          path: kitePath,
          center: {
            x: Math.cos(mid) * medR,
            y: Math.sin(mid) * medR,
            r: medR,
            angle: mid,
          },
          shape: "kite",
          shapeRadius: 18,
        });
      }

      // Build symmetry axis descriptors (primary mirror = vertical, orthogonal = horizontal, diagonals = secondary)
      for (let i = 0; i < segments / 2; i++) {
        const angle = baseOffset + i * step;
        const isMainMirror = i === 0;
        const isOrtho = Math.abs(Math.cos(angle)) > 0.99;
        this.axes.push({
          id: `axis-${i}`,
          angle,
          type: isMainMirror ? "mirror" : isOrtho ? "cardinal" : "diagonal",
          label: isMainMirror ? "Symmetry Mirror" : isOrtho ? "Horizontal Axis" : `Fold Axis ${i}`,
        });
      }

      // Build decorative border elements (cusps, alternating diamond cabochons, pearl beads)
      this._buildBorderOrnaments(segments, baseOffset);
    }

    _buildBorderOrnaments(segments, baseOffset) {
      const rw = Config.roseWindow;
      const cuspCount = segments * 2;
      const pearlCount = segments * 6;
      const cabochonCount = segments * 2;

      this.border.cusps = [];
      for (let i = 0; i < cuspCount; i++) {
        const angle = baseOffset + (i / cuspCount) * Math.PI * 2;
        this.border.cusps.push({
          angle,
          x: Math.cos(angle) * rw.frameInner,
          y: Math.sin(angle) * rw.frameInner,
          isMajor: i % 2 === 0,
        });
      }

      this.border.cabochons = [];
      const cabRadius = (rw.frameInner + rw.frameOuter) / 2;
      for (let i = 0; i < cabochonCount; i++) {
        const angle = baseOffset + (i / cabochonCount) * Math.PI * 2;
        const color = Config.stainedGlass[i % Config.stainedGlass.length];
        this.border.cabochons.push({
          angle,
          x: Math.cos(angle) * cabRadius,
          y: Math.sin(angle) * cabRadius,
          isMajor: i % 2 === 0,
          colorId: color.id,
        });
      }

      this.border.pearls = [];
      const pearlRadius = rw.frameInner + 5;
      for (let i = 0; i < pearlCount; i++) {
        const angle = baseOffset + (i / pearlCount) * Math.PI * 2;
        this.border.pearls.push({
          angle,
          x: Math.cos(angle) * pearlRadius,
          y: Math.sin(angle) * pearlRadius,
          skip: i % 3 === 0, // Leaves clean room around cabochons
        });
      }
    }

    /**
     * Build perimeter connection-point sockets on each rose window pane.
     * Used to align and tether shared bobbins accurately across symmetry zones.
     */
    _buildPaneConnectionPoints(pane) {
      const c = pane.center;
      const a = c.angle;
      const r = pane.shapeRadius;
      const radialOffset = pane.shape === "lancet" ? r * 1.15 : pane.shape === "circle" ? r * 0.92 : r * 0.98;
      const sideOffset = pane.shape === "lancet" ? r * 0.56 : r * 0.72;
      const tangentX = -Math.sin(a);
      const tangentY = Math.cos(a);
      const cos = Math.cos(a);
      const sin = Math.sin(a);

      const points = [
        {
          id: `${pane.id}:inner`,
          paneId: pane.id,
          role: "inner",
          x: c.x - cos * radialOffset,
          y: c.y - sin * radialOffset,
          angle: a + Math.PI,
        },
        {
          id: `${pane.id}:outer`,
          paneId: pane.id,
          role: "outer",
          x: c.x + cos * radialOffset,
          y: c.y + sin * radialOffset,
          angle: a,
        },
      ];

      if (pane.shape === "circle" || pane.shape === "lancet" || pane.shape === "petal") {
        points.push(
          {
            id: `${pane.id}:lat-l`,
            paneId: pane.id,
            role: "lateral",
            x: c.x - tangentX * sideOffset,
            y: c.y - tangentY * sideOffset,
            angle: a - Math.PI / 2,
          },
          {
            id: `${pane.id}:lat-r`,
            paneId: pane.id,
            role: "lateral",
            x: c.x + tangentX * sideOffset,
            y: c.y + tangentY * sideOffset,
            angle: a + Math.PI / 2,
          }
        );
      }

      return points;
    }

    /**
     * Collect all connection points across the rose window (optionally filtered by zone/role).
     */
    getAllConnectionPoints(filterZoneId = null, targetOnly = false) {
      const out = [];
      for (let i = 0; i < this.panes.length; i++) {
        const pane = this.panes[i];
        if (filterZoneId && pane.ring !== filterZoneId) continue;
        if (targetOnly && pane.role !== "target") continue;
        const pts = pane.connectionPoints || [];
        for (let j = 0; j < pts.length; j++) {
          out.push(pts[j]);
        }
      }
      return out;
    }

    /**
     * Scalloped inner petal path with softly rounded outer arch.
     */
    _buildPetalPath(rInner, rOuter, a0, a1, archLift) {
      const p = new Path2D();
      const mid = (a0 + a1) / 2;
      const peakR = rOuter + (rOuter - rInner) * archLift;

      p.moveTo(Math.cos(a0) * rInner, Math.sin(a0) * rInner);
      p.lineTo(Math.cos(a0) * (rOuter - 8), Math.sin(a0) * (rOuter - 8));
      p.quadraticCurveTo(
        Math.cos(mid) * peakR,
        Math.sin(mid) * peakR,
        Math.cos(a1) * (rOuter - 8),
        Math.sin(a1) * (rOuter - 8)
      );
      p.lineTo(Math.cos(a1) * rInner, Math.sin(a1) * rInner);
      p.arc(0, 0, rInner, a1, a0, true);
      p.closePath();
      return p;
    }

    /**
     * Pointed gothic lancet window arch path.
     */
    _buildLancetPath(rInner, rOuter, a0, a1) {
      const p = new Path2D();
      const mid = (a0 + a1) / 2;
      const shoulderR = rInner + (rOuter - rInner) * 0.66;
      const spread = (a1 - a0) * 0.24;

      p.moveTo(Math.cos(a0) * rInner, Math.sin(a0) * rInner);
      p.lineTo(Math.cos(a0) * shoulderR, Math.sin(a0) * shoulderR);
      p.quadraticCurveTo(
        Math.cos(a0 + spread * 0.35) * (rOuter - 4),
        Math.sin(a0 + spread * 0.35) * (rOuter - 4),
        Math.cos(mid) * rOuter,
        Math.sin(mid) * rOuter
      );
      p.quadraticCurveTo(
        Math.cos(a1 - spread * 0.35) * (rOuter - 4),
        Math.sin(a1 - spread * 0.35) * (rOuter - 4),
        Math.cos(a1) * shoulderR,
        Math.sin(a1) * shoulderR
      );
      p.lineTo(Math.cos(a1) * rInner, Math.sin(a1) * rInner);
      p.arc(0, 0, rInner, a1, a0, true);
      p.closePath();
      return p;
    }

    /**
     * Curved outer crown kite pane tucked neatly between circular medallions.
     */
    _buildKitePath(rInner, rOuter, midAngle, halfSpan) {
      const p = new Path2D();
      const rMid = rInner + (rOuter - rInner) * 0.5;
      p.moveTo(Math.cos(midAngle) * rInner, Math.sin(midAngle) * rInner);
      p.quadraticCurveTo(
        Math.cos(midAngle - halfSpan * 0.92) * (rMid - 4),
        Math.sin(midAngle - halfSpan * 0.92) * (rMid - 4),
        Math.cos(midAngle) * rOuter,
        Math.sin(midAngle) * rOuter
      );
      p.quadraticCurveTo(
        Math.cos(midAngle + halfSpan * 0.92) * (rMid - 4),
        Math.sin(midAngle + halfSpan * 0.92) * (rMid - 4),
        Math.cos(midAngle) * rInner,
        Math.sin(midAngle) * rInner
      );
      p.closePath();
      return p;
    }

    getColorSpec(colorId) {
      return this.colorById.get(colorId) || Config.stainedGlass[0];
    }

    getPaneById(id) {
      return this.paneById.get(id) || null;
    }

    /**
     * Find all mirrored peers sharing the same symmetryKey across the rose window.
     */
    getSymmetricPeers(pane) {
      if (!pane) return [];
      return this.panes.filter(
        (candidate) => candidate.id !== pane.id && candidate.symmetryKey === pane.symmetryKey
      );
    }

    /**
     * Accurate Path2D hit-testing in logical world coordinates (centered at 0,0).
     */
    hitTest(ctx, worldX, worldY) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      let hit = null;
      for (let i = this.panes.length - 1; i >= 0; i--) {
        const pane = this.panes[i];
        if (ctx.isPointInPath(pane.path, worldX, worldY)) {
          hit = pane;
          break;
        }
      }
      ctx.restore();
      return hit;
    }

    /**
     * Summary counts for HUD/debug telemetry.
     */
    getSummary() {
      let source = 0;
      let target = 0;
      let filled = 0;
      let axis = 0;
      for (let i = 0; i < this.panes.length; i++) {
        const p = this.panes[i];
        if (p.role === "source") source++;
        else if (p.role === "target") {
          target++;
          if (p.currentColorId !== null) filled++;
        } else axis++;
      }
      return {
        total: this.panes.length,
        source,
        target,
        filled,
        axis,
        axes: this.axes.length,
      };
    }

    /**
     * Per-zone target/filled/source breakdown for the Puzzle Areas panel.
     */
    getZoneStats() {
      const zones = Config.puzzleZones || [];
      return zones.map((zone) => {
        let source = 0;
        let target = 0;
        let filled = 0;
        let axis = 0;
        for (let i = 0; i < this.panes.length; i++) {
          const p = this.panes[i];
          if (p.ring !== zone.id) continue;
          if (p.role === "source") source++;
          else if (p.role === "target") {
            target++;
            if (p.currentColorId !== null) filled++;
          } else {
            axis++;
          }
        }
        return {
          ...zone,
          source,
          target,
          filled,
          axis,
          complete: target > 0 && filled === target,
        };
      });
    }

    /**
     * Look up zone metadata by ring id ('inner' | 'lancet' | 'medallion' | 'crown').
     */
    getZoneMeta(ringId) {
      const zones = Config.puzzleZones || [];
      return zones.find((z) => z.id === ringId) || null;
    }

    /**
     * Clear any user-placed colors from target puzzle slots.
     */
    resetTargets() {
      for (let i = 0; i < this.panes.length; i++) {
        if (this.panes[i].role === "target") {
          this.panes[i].currentColorId = null;
        }
      }
    }
  }

  KB.RoseWindow = RoseWindow;
})(window);

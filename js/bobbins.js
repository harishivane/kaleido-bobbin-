/**
 * Kaleido Bobbin — Symmetry Shared Bobbins Module (Phase 4)
 *
 * Defines:
 * - 5 distinct shared stained-glass bobbin shapes (petal, lancet, medallion, kite, quatrefoil)
 * - Rotation properties (snap step, target angle, smooth easing, mirror reflection, auto-spin)
 * - Local & world-space connection points (pins/ports) with compatibility matching
 * - BobbinSystem managing active palette selection, mirrored twin preview,
 *   placed shared bobbins, and real-time connection-point alignment detection.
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

  /**
   * Reusable local-space shape definitions (origin 0,0, pointing outward along +X).
   * Each shape defines its geometry builder, symmetry mode, rotation step, and connection pins.
   */
  const SharedShapes = Object.freeze({
    petal: Object.freeze({
      id: "petal",
      name: "Collar Petal",
      shortName: "Petal",
      zoneId: "inner",
      defaultColorId: "amber",
      baseRadius: 20,
      symmetryMode: "mirror",
      rotationStep: Math.PI / 4,
      svgPath: "M -14 -8 L 3 -12 Q 18 0 3 12 L -14 8 Q -10 0 -14 -8 Z",
      buildPath(ctx, r) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.72, -r * 0.48);
        ctx.lineTo(r * 0.16, -r * 0.68);
        ctx.quadraticCurveTo(r * 1.12, 0, r * 0.16, r * 0.68);
        ctx.lineTo(-r * 0.72, r * 0.48);
        ctx.quadraticCurveTo(-r * 0.48, 0, -r * 0.72, -r * 0.48);
        ctx.closePath();
      },
      pins: Object.freeze([
        { id: "base", role: "inner", x: -0.62, y: 0 },
        { id: "tip", role: "outer", x: 0.76, y: 0 },
        { id: "wing-l", role: "lateral", x: 0.08, y: -0.62 },
        { id: "wing-r", role: "lateral", x: 0.08, y: 0.62 },
      ]),
    }),

    lancet: Object.freeze({
      id: "lancet",
      name: "Gothic Lancet",
      shortName: "Lancet",
      zoneId: "lancet",
      defaultColorId: "ruby",
      baseRadius: 24,
      symmetryMode: "mirror",
      rotationStep: Math.PI / 4,
      svgPath: "M -18 -7 L 2 -11 Q 14 -6 20 0 Q 14 6 2 11 L -18 7 Z",
      buildPath(ctx, r) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.92, -r * 0.38);
        ctx.lineTo(r * 0.12, -r * 0.52);
        ctx.quadraticCurveTo(r * 0.68, -r * 0.36, r * 1.05, 0);
        ctx.quadraticCurveTo(r * 0.68, r * 0.36, r * 0.12, r * 0.52);
        ctx.lineTo(-r * 0.92, r * 0.38);
        ctx.closePath();
      },
      pins: Object.freeze([
        { id: "sill", role: "inner", x: -0.9, y: 0 },
        { id: "apex", role: "outer", x: 1.02, y: 0 },
        { id: "arch-l", role: "lateral", x: 0.08, y: -0.5 },
        { id: "arch-r", role: "lateral", x: 0.08, y: 0.5 },
        { id: "seam-l", role: "seam", x: -0.42, y: -0.44 },
        { id: "seam-r", role: "seam", x: -0.42, y: 0.44 },
      ]),
    }),

    medallion: Object.freeze({
      id: "medallion",
      name: "Rose Medallion",
      shortName: "Medallion",
      zoneId: "medallion",
      defaultColorId: "emerald",
      baseRadius: 21,
      symmetryMode: "mirror",
      rotationStep: Math.PI / 4,
      svgPath: "M 0 -16 A 16 16 0 1 1 -0.01 -16 Z",
      buildPath(ctx, r) {
        // Scalloped 8-point jewel medallion outline
        const lobes = 8;
        ctx.beginPath();
        for (let i = 0; i <= lobes * 2; i++) {
          const a = (i / (lobes * 2)) * Math.PI * 2;
          const rad = i % 2 === 0 ? r * 0.96 : r * 0.78;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      },
      pins: Object.freeze([
        { id: "west", role: "inner", x: -0.92, y: 0 },
        { id: "east", role: "outer", x: 0.92, y: 0 },
        { id: "north", role: "lateral", x: 0, y: -0.92 },
        { id: "south", role: "lateral", x: 0, y: 0.92 },
        { id: "diag-nw", role: "bridge", x: -0.65, y: -0.65 },
        { id: "diag-se", role: "bridge", x: 0.65, y: 0.65 },
      ]),
    }),

    kite: Object.freeze({
      id: "kite",
      name: "Crown Kite",
      shortName: "Kite",
      zoneId: "crown",
      defaultColorId: "amethyst",
      baseRadius: 22,
      symmetryMode: "mirror",
      rotationStep: Math.PI / 4,
      svgPath: "M -18 0 Q -2 -14 18 0 Q -2 14 -18 0 Z",
      buildPath(ctx, r) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.94, 0);
        ctx.quadraticCurveTo(-r * 0.08, -r * 0.68, r * 0.94, 0);
        ctx.quadraticCurveTo(-r * 0.08, r * 0.68, -r * 0.94, 0);
        ctx.closePath();
      },
      pins: Object.freeze([
        { id: "tail", role: "inner", x: -0.92, y: 0 },
        { id: "nose", role: "outer", x: 0.92, y: 0 },
      ]),
    }),

    quatrefoil: Object.freeze({
      id: "quatrefoil",
      name: "Axis Quatrefoil",
      shortName: "Quatrefoil",
      zoneId: "medallion",
      defaultColorId: "sapphire",
      baseRadius: 22,
      symmetryMode: "radial-4",
      rotationStep: Math.PI / 2,
      svgPath:
        "M 0 -17 Q 7 -17 7 -7 Q 17 -7 17 0 Q 17 7 7 7 Q 7 17 0 17 Q -7 17 -7 7 Q -17 7 -17 0 Q -17 -7 -7 -7 Q -7 -17 0 -17 Z",
      buildPath(ctx, r) {
        ctx.beginPath();
        const k = r * 0.42;
        const tip = r * 0.98;
        ctx.moveTo(tip, 0);
        for (let i = 0; i < 4; i++) {
          const a0 = (i * Math.PI) / 2;
          const aMid = a0 + Math.PI / 4;
          const a1 = a0 + Math.PI / 2;
          ctx.quadraticCurveTo(
            Math.cos(a0 + 0.34) * tip,
            Math.sin(a0 + 0.34) * tip,
            Math.cos(aMid) * k * 1.15,
            Math.sin(aMid) * k * 1.15
          );
          ctx.quadraticCurveTo(
            Math.cos(a1 - 0.34) * tip,
            Math.sin(a1 - 0.34) * tip,
            Math.cos(a1) * tip,
            Math.sin(a1) * tip
          );
        }
        ctx.closePath();
      },
      pins: Object.freeze([
        { id: "e", role: "outer", x: 0.95, y: 0 },
        { id: "s", role: "lateral", x: 0, y: 0.95 },
        { id: "w", role: "inner", x: -0.95, y: 0 },
        { id: "n", role: "lateral", x: 0, y: -0.95 },
      ]),
    }),

    starwheel: Object.freeze({
      id: "starwheel",
      name: "Star Wheel",
      shortName: "Star",
      zoneId: "crown",
      defaultColorId: "rosewood",
      baseRadius: 23,
      symmetryMode: "radial-6",
      rotationStep: Math.PI / 6,
      svgPath: "M 0 -18 L 5 -6 L 17 -8 L 8 2 L 14 14 L 0 8 L -14 14 L -8 2 L -17 -8 L -5 -6 Z",
      buildPath(ctx, r) {
        const points = 6;
        ctx.beginPath();
        for (let i = 0; i < points * 2; i++) {
          const a = (i / (points * 2)) * Math.PI * 2;
          const rad = i % 2 === 0 ? r * 0.98 : r * 0.48;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      },
      pins: Object.freeze([
        { id: "sp-0", role: "outer", x: 0.96, y: 0 },
        { id: "sp-1", role: "seam", x: 0.48, y: 0.83 },
        { id: "sp-2", role: "lateral", x: -0.48, y: 0.83 },
        { id: "sp-3", role: "inner", x: -0.96, y: 0 },
        { id: "sp-4", role: "lateral", x: -0.48, y: -0.83 },
        { id: "sp-5", role: "seam", x: 0.48, y: -0.83 },
      ]),
    }),
  });

  const ShapeOrder = Object.freeze(["petal", "lancet", "medallion", "kite", "quatrefoil", "starwheel"]);

  class Bobbin {
    constructor(options = {}) {
      const shape = SharedShapes[options.shapeId] || SharedShapes.petal;
      this.id = options.id || `bobbin-${shape.id}`;
      this.shapeId = shape.id;
      this.shape = shape;
      this.colorId = options.colorId || shape.defaultColorId;

      this.x = options.x || 0;
      this.y = options.y || 0;
      this.radius = options.radius || shape.baseRadius;

      // Explicit rotation properties
      this.rotation = options.rotation || 0;
      this.targetRotation = options.rotation || 0;
      this.rotationStep = options.rotationStep || shape.rotationStep || Config.bobbinSystem.defaultRotationStep;
      this.angularVelocity = 0;
      this.spinSpeed = options.spinSpeed || 0;
      this.autoSpin = Boolean(options.autoSpin);
      this.canRotate = options.canRotate !== false;

      // Symmetry sharing properties
      this.symmetryMode = options.symmetryMode || shape.symmetryMode;
      this.mirrored = options.mirrored !== false;
      this.placedPaneId = options.placedPaneId || null;
      this.pairedBobbinId = options.pairedBobbinId || null;
    }

    rotateBy(steps = 1, customStepRad = null) {
      if (!this.canRotate) return this.targetRotation;
      this.autoSpin = false;
      const step = customStepRad !== null ? customStepRad : this.rotationStep;
      this.targetRotation += steps * step;
      return this.targetRotation;
    }

    setTargetRotation(angleRad) {
      if (!this.canRotate) return;
      this.autoSpin = false;
      this.targetRotation = angleRad;
    }

    getRotationDegrees() {
      return Math.round((normalizeAngle(this.targetRotation) * 180) / Math.PI) % 360;
    }

    /**
     * Reflect angle across the vertical mirror line (X -> -X).
     */
    getMirroredRotation(angle = this.rotation) {
      return Math.PI - angle;
    }

    update(dt) {
      if (this.autoSpin && this.spinSpeed !== 0) {
        this.targetRotation += this.spinSpeed * dt;
      }
      const ease = Math.min(1, dt * Config.bobbinSystem.rotationEaseSpeed);
      const diff = this.targetRotation - this.rotation;
      this.angularVelocity = diff / Math.max(dt, 0.001);
      this.rotation += diff * ease;
      if (Math.abs(diff) < 0.0008) {
        this.rotation = this.targetRotation;
        this.angularVelocity = 0;
      }
    }

    /**
     * Compute world-space connection points (pins) for this bobbin at any pose.
     */
    getWorldPins(x = this.x, y = this.y, rotation = this.rotation) {
      const cos = Math.cos(rotation);
      const sin = Math.sin(rotation);
      const r = this.radius;
      return this.shape.pins.map((pin) => {
        const lx = pin.x * r;
        const ly = pin.y * r;
        return {
          id: `${this.id}:${pin.id}`,
          pinId: pin.id,
          role: pin.role,
          x: x + lx * cos - ly * sin,
          y: y + lx * sin + ly * cos,
          angle: rotation + Math.atan2(ly, lx),
        };
      });
    }

    /**
     * Return mirrored twin pose reflected across the vertical symmetry axis (x = 0).
     */
    getMirroredPose(x = this.x, y = this.y, rotation = this.rotation) {
      return {
        x: -x,
        y,
        rotation: this.getMirroredRotation(rotation),
      };
    }

    clone(overrides = {}) {
      return new Bobbin({
        id: overrides.id || `${this.shapeId}-${Math.random().toString(36).slice(2, 7)}`,
        shapeId: overrides.shapeId || this.shapeId,
        colorId: overrides.colorId || this.colorId,
        x: overrides.x !== undefined ? overrides.x : this.x,
        y: overrides.y !== undefined ? overrides.y : this.y,
        radius: overrides.radius !== undefined ? overrides.radius : this.radius,
        rotation: overrides.rotation !== undefined ? overrides.rotation : this.targetRotation,
        rotationStep: this.rotationStep,
        symmetryMode: this.symmetryMode,
        mirrored: overrides.mirrored !== undefined ? overrides.mirrored : this.mirrored,
        placedPaneId: overrides.placedPaneId || null,
      });
    }
  }

  class BobbinSystem {
    constructor() {
      // Prototype palette of shared bobbins selectable in the right-hand tray
      this.templates = ShapeOrder.map(
        (shapeId) =>
          new Bobbin({
            id: `tpl-${shapeId}`,
            shapeId,
            colorId: SharedShapes[shapeId].defaultColorId,
            rotation: 0,
            mirrored: true,
          })
      );

      this.activeShapeId = ShapeOrder[0];
      this.placedBobbins = []; // Placed on rose window panes (with mirror twins synced)
      this.alignment = null; // Live connection-point match preview
      this.mirrorEnabled = true;
      this.showConnectionPoints = Config.kaleido.showConnectionPointsByDefault;
      this.placementCounter = 0;

      // Phase 5 movement, selection & drag state
      this.cursorPos = { x: 148, y: -48 }; // Logical world pos for keyboard/mouse active bobbin
      this.controlMode = "mouse"; // 'mouse' | 'keyboard'
      this.selectedBobbinId = null;
      this.draggingBobbinId = null;
      this.dragOffset = { x: 0, y: 0 };
      this.hoveredBobbinId = null;
    }

    getSelectedBobbin() {
      if (!this.selectedBobbinId) return null;
      return this.placedBobbins.find((b) => b.id === this.selectedBobbinId) || null;
    }

    getDraggingBobbin() {
      if (!this.draggingBobbinId) return null;
      return this.placedBobbins.find((b) => b.id === this.draggingBobbinId) || null;
    }

    getActiveControlledBobbin() {
      return this.getDraggingBobbin() || this.getSelectedBobbin() || this.getActiveTemplate();
    }

    selectBobbin(bobbinId) {
      if (!bobbinId) {
        this.selectedBobbinId = null;
        return null;
      }
      const found = this.placedBobbins.find((b) => b.id === bobbinId) || null;
      this.selectedBobbinId = found ? found.id : null;
      if (found) {
        this.cursorPos.x = found.x;
        this.cursorPos.y = found.y;
      }
      return found;
    }

    cycleSelection(delta = 1) {
      if (!this.placedBobbins.length) {
        this.selectedBobbinId = null;
        return null;
      }
      const idx = this.placedBobbins.findIndex((b) => b.id === this.selectedBobbinId);
      const nextIdx =
        idx < 0
          ? 0
          : (idx + delta + this.placedBobbins.length) % this.placedBobbins.length;
      return this.selectBobbin(this.placedBobbins[nextIdx].id);
    }

    /**
     * Hit-test placed bobbins from top (most recently placed) down.
     */
    findBobbinAt(worldX, worldY) {
      for (let i = this.placedBobbins.length - 1; i >= 0; i--) {
        const b = this.placedBobbins[i];
        const dist = Math.hypot(worldX - b.x, worldY - b.y);
        if (dist <= b.radius + 6) {
          return b;
        }
      }
      return null;
    }

    clampToBounds(x, y) {
      const maxR = Config.bobbinSystem.moveBoundsRadius;
      const minR = Config.world.bobbinRadius + 16;
      const dist = Math.hypot(x, y);
      if (dist < minR) {
        const a = dist > 0.001 ? Math.atan2(y, x) : 0;
        return { x: Math.cos(a) * minR, y: Math.sin(a) * minR };
      }
      if (dist <= maxR) return { x, y };
      const scale = maxR / dist;
      return { x: x * scale, y: y * scale };
    }

    /**
     * Detect pairwise bobbin overlaps and resolve them with smooth separation.
     * Prevents bobbins from stacking invalidly on top of each other or the central oculus.
     */
    resolveCollisions() {
      const list = this.placedBobbins;
      let collisionCount = 0;

      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        // Keep outside central oculus
        const centerClamped = this.clampToBounds(a.x, a.y);
        a.x = centerClamped.x;
        a.y = centerClamped.y;

        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = (a.radius + b.radius) * 0.84;

          if (dist < minDist) {
            collisionCount++;
            const nx = dist > 0.001 ? dx / dist : 1;
            const ny = dist > 0.001 ? dy / dist : 0;
            const overlap = minDist - dist;

            // Pinned or dragged bobbins hold their ground; free bobbins yield
            const aFixed = Boolean(a.placedPaneId) || this.draggingBobbinId === a.id;
            const bFixed = Boolean(b.placedPaneId) || this.draggingBobbinId === b.id;

            if (aFixed && !bFixed) {
              const cB = this.clampToBounds(b.x + nx * overlap, b.y + ny * overlap);
              b.x = cB.x;
              b.y = cB.y;
            } else if (!aFixed && bFixed) {
              const cA = this.clampToBounds(a.x - nx * overlap, a.y - ny * overlap);
              a.x = cA.x;
              a.y = cA.y;
            } else if (!aFixed && !bFixed) {
              const half = overlap * 0.5;
              const cA = this.clampToBounds(a.x - nx * half, a.y - ny * half);
              const cB = this.clampToBounds(b.x + nx * half, b.y + ny * half);
              a.x = cA.x;
              a.y = cA.y;
              b.x = cB.x;
              b.y = cB.y;
            }
          }
        }
      }

      return collisionCount;
    }

    /**
     * Sync a placed bobbin's mirrored twin position & rotation across x = 0.
     */
    syncTwin(bobbin) {
      if (!bobbin || !bobbin.pairedBobbinId) return;
      const twin = this.placedBobbins.find((b) => b.id === bobbin.pairedBobbinId);
      if (!twin) return;
      const pose = bobbin.getMirroredPose(bobbin.x, bobbin.y, bobbin.targetRotation);
      twin.x = pose.x;
      twin.y = pose.y;
      twin.setTargetRotation(pose.rotation);
    }

    moveBy(dx, dy, roseWindow = null) {
      if (dx === 0 && dy === 0) return false;
      const target = this.getDraggingBobbin() || this.getSelectedBobbin();
      if (target) {
        const clamped = this.clampToBounds(target.x + dx, target.y + dy);
        target.x = clamped.x;
        target.y = clamped.y;
        this.cursorPos.x = clamped.x;
        this.cursorPos.y = clamped.y;
        this.syncTwin(target);
        if (roseWindow) {
          // Detach pane link while freely dragged/nudged until snapped
          this._clearPaneTint(target.placedPaneId, roseWindow);
          target.placedPaneId = null;
          if (target.pairedBobbinId) {
            const twin = this.placedBobbins.find((b) => b.id === target.pairedBobbinId);
            if (twin) {
              this._clearPaneTint(twin.placedPaneId, roseWindow);
              twin.placedPaneId = null;
            }
          }
        }
        return true;
      }

      const clamped = this.clampToBounds(this.cursorPos.x + dx, this.cursorPos.y + dy);
      this.cursorPos.x = clamped.x;
      this.cursorPos.y = clamped.y;
      this.controlMode = "keyboard";
      return true;
    }

    beginDrag(bobbinId, worldX, worldY) {
      const b = this.placedBobbins.find((item) => item.id === bobbinId);
      if (!b) return null;
      this.draggingBobbinId = b.id;
      this.selectedBobbinId = b.id;
      this.dragOffset.x = b.x - worldX;
      this.dragOffset.y = b.y - worldY;
      this.controlMode = "mouse";
      return b;
    }

    updateDrag(worldX, worldY, roseWindow) {
      const b = this.getDraggingBobbin();
      if (!b) return false;
      const clamped = this.clampToBounds(worldX + this.dragOffset.x, worldY + this.dragOffset.y);
      b.x = clamped.x;
      b.y = clamped.y;
      this.cursorPos.x = clamped.x;
      this.cursorPos.y = clamped.y;
      this.syncTwin(b);
      if (roseWindow) {
        if (b.placedPaneId) {
          this._clearPaneTint(b.placedPaneId, roseWindow);
          b.placedPaneId = null;
        }
        if (b.pairedBobbinId) {
          const twin = this.placedBobbins.find((item) => item.id === b.pairedBobbinId);
          if (twin && twin.placedPaneId) {
            this._clearPaneTint(twin.placedPaneId, roseWindow);
            twin.placedPaneId = null;
          }
        }
      }
      return true;
    }

    endDrag(roseWindow) {
      const b = this.getDraggingBobbin();
      if (!b) return null;
      this.draggingBobbinId = null;

      // Snap cleanly into the pane under the released bobbin (plus mirrored peer)
      if (roseWindow) {
        const hitPane = roseWindow.panes.reduce((best, p) => {
          const d = Math.hypot(p.center.x - b.x, p.center.y - b.y);
          if (d <= p.shapeRadius * 1.45 && (!best || d < best.d)) {
            return { pane: p, d };
          }
          return best;
        }, null);

        if (hitPane) {
          b.x = hitPane.pane.center.x;
          b.y = hitPane.pane.center.y;
          b.placedPaneId = hitPane.pane.id;
          if (hitPane.pane.role === "target") {
            hitPane.pane.currentColorId = b.colorId;
          }
          if (b.pairedBobbinId) {
            const twin = this.placedBobbins.find((item) => item.id === b.pairedBobbinId);
            const peers = roseWindow.getSymmetricPeers(hitPane.pane);
            if (twin && peers[0]) {
              twin.x = peers[0].center.x;
              twin.y = peers[0].center.y;
              twin.placedPaneId = peers[0].id;
              if (peers[0].role === "target") {
                peers[0].currentColorId = twin.colorId;
              }
            } else {
              this.syncTwin(b);
            }
          }
        }
      }
      return b;
    }

    _clearPaneTint(paneId, roseWindow) {
      if (!paneId || !roseWindow) return;
      const pane = roseWindow.getPaneById(paneId);
      if (pane && pane.role === "target") {
        pane.currentColorId = null;
      }
    }

    getActiveTemplate() {
      return (
        this.templates.find((tpl) => tpl.shapeId === this.activeShapeId) || this.templates[0]
      );
    }

    selectShape(shapeId) {
      if (!SharedShapes[shapeId]) return null;
      this.activeShapeId = shapeId;
      this.selectedBobbinId = null;
      return this.getActiveTemplate();
    }

    cycleColor(delta = 1) {
      const target = this.getSelectedBobbin();
      const tpl = target || this.getActiveTemplate();
      const colors = Config.stainedGlass;
      const idx = Math.max(0, colors.findIndex((c) => c.id === tpl.colorId));
      const next = colors[(idx + delta + colors.length) % colors.length];
      tpl.colorId = next.id;
      if (target && target.pairedBobbinId) {
        const twin = this.placedBobbins.find((b) => b.id === target.pairedBobbinId);
        if (twin) twin.colorId = next.id;
      }
      return next;
    }

    rotateActive(steps = 1, fine = false) {
      const customStep = fine ? Config.bobbinSystem.fineRotationStep : null;
      const selected = this.getSelectedBobbin();
      if (selected) {
        const ang = selected.rotateBy(steps, customStep);
        this.syncTwin(selected);
        return ang;
      }
      return this.getActiveTemplate().rotateBy(steps, customStep);
    }

    toggleMirror() {
      this.mirrorEnabled = !this.mirrorEnabled;
      this.templates.forEach((tpl) => {
        tpl.mirrored = this.mirrorEnabled;
      });
      return this.mirrorEnabled;
    }

    toggleConnectionPoints() {
      this.showConnectionPoints = !this.showConnectionPoints;
      return this.showConnectionPoints;
    }

    reset() {
      this.placedBobbins.length = 0;
      this.alignment = null;
      this.placementCounter = 0;
      this.selectedBobbinId = null;
      this.draggingBobbinId = null;
      this.hoveredBobbinId = null;
      this.cursorPos.x = 148;
      this.cursorPos.y = -48;
      this.controlMode = "mouse";
      this.activeShapeId = ShapeOrder[0];
      this.templates.forEach((tpl) => {
        tpl.setTargetRotation(0);
        tpl.rotation = 0;
        tpl.colorId = SharedShapes[tpl.shapeId].defaultColorId;
        tpl.mirrored = this.mirrorEnabled;
      });
    }

    /**
     * Place the active shared bobbin freely at world coordinates (with mirrored twin).
     */
    placeAtPosition(x, y, roseWindow = null) {
      const tpl = this.getActiveTemplate();
      const clamped = this.clampToBounds(x, y);
      const groupId = ++this.placementCounter;
      const angle = Math.atan2(clamped.y, clamped.x) + tpl.targetRotation;

      const primary = tpl.clone({
        id: `placed-${groupId}-a`,
        x: clamped.x,
        y: clamped.y,
        rotation: angle,
        mirrored: this.mirrorEnabled,
        placedPaneId: null,
      });
      this.placedBobbins.push(primary);

      if (this.mirrorEnabled && Math.abs(clamped.x) > 8) {
        const pose = primary.getMirroredPose(primary.x, primary.y, primary.rotation);
        const twin = tpl.clone({
          id: `placed-${groupId}-b`,
          x: pose.x,
          y: pose.y,
          rotation: pose.rotation,
          mirrored: true,
          placedPaneId: null,
        });
        primary.pairedBobbinId = twin.id;
        twin.pairedBobbinId = primary.id;
        this.placedBobbins.push(twin);
      }

      this.selectedBobbinId = primary.id;
      this.cursorPos.x = primary.x;
      this.cursorPos.y = primary.y;
      if (roseWindow) {
        this.updateAlignment(primary.x, primary.y, roseWindow, null);
      }
      return primary;
    }

    removeBobbin(bobbinId, roseWindow) {
      const idx = this.placedBobbins.findIndex((b) => b.id === bobbinId);
      if (idx < 0) return false;
      const removed = this.placedBobbins.splice(idx, 1)[0];
      this._clearPaneTint(removed.placedPaneId, roseWindow);

      if (removed.pairedBobbinId) {
        const pIdx = this.placedBobbins.findIndex((b) => b.id === removed.pairedBobbinId);
        if (pIdx >= 0) {
          const partner = this.placedBobbins.splice(pIdx, 1)[0];
          this._clearPaneTint(partner.placedPaneId, roseWindow);
        }
      }
      if (
        this.selectedBobbinId === removed.id ||
        this.selectedBobbinId === removed.pairedBobbinId
      ) {
        this.selectedBobbinId = null;
      }
      if (this.draggingBobbinId === removed.id) {
        this.draggingBobbinId = null;
      }
      return true;
    }

    /**
     * Place the active shared bobbin onto a rose window pane (plus mirrored twin if enabled).
     * Clicking a pane that already has a placed bobbin replaces or clears it cleanly.
     */
    placeOnPane(pane, roseWindow) {
      if (!pane || !roseWindow) return null;
      const tpl = this.getActiveTemplate();

      // Remove any existing bobbin on this pane (and its paired mirror twin)
      this.removeByPane(pane.id, roseWindow);

      const groupId = ++this.placementCounter;
      const primary = tpl.clone({
        id: `placed-${groupId}-a`,
        x: pane.center.x,
        y: pane.center.y,
        rotation: pane.center.angle + tpl.targetRotation,
        mirrored: this.mirrorEnabled,
        placedPaneId: pane.id,
      });

      this.placedBobbins.push(primary);

      // Update pane tint preview if placing onto a target slot
      if (pane.role === "target") {
        pane.currentColorId = primary.colorId;
      }

      // Sync mirrored twin across vertical axis if mirror sharing is enabled
      if (this.mirrorEnabled && pane.role !== "axis") {
        const peers = roseWindow.getSymmetricPeers(pane);
        const peer = peers[0];
        if (peer) {
          this.removeByPane(peer.id, roseWindow, true);
          const twinPose = primary.getMirroredPose(primary.x, primary.y, primary.rotation);
          const twin = tpl.clone({
            id: `placed-${groupId}-b`,
            x: peer.center.x,
            y: peer.center.y,
            rotation: twinPose.rotation,
            mirrored: true,
            placedPaneId: peer.id,
          });
          primary.pairedBobbinId = twin.id;
          twin.pairedBobbinId = primary.id;
          this.placedBobbins.push(twin);
          if (peer.role === "target") {
            peer.currentColorId = twin.colorId;
          }
        }
      }

      return primary;
    }

    removeByPane(paneId, roseWindow, skipPartner = false) {
      const idx = this.placedBobbins.findIndex((b) => b.placedPaneId === paneId);
      if (idx < 0) return false;
      const removed = this.placedBobbins.splice(idx, 1)[0];

      if (roseWindow) {
        const pane = roseWindow.getPaneById(paneId);
        if (pane && pane.role === "target") {
          pane.currentColorId = null;
        }
      }

      if (!skipPartner && removed.pairedBobbinId) {
        const pIdx = this.placedBobbins.findIndex((b) => b.id === removed.pairedBobbinId);
        if (pIdx >= 0) {
          const partner = this.placedBobbins.splice(pIdx, 1)[0];
          if (roseWindow && partner.placedPaneId) {
            const pPane = roseWindow.getPaneById(partner.placedPaneId);
            if (pPane && pPane.role === "target") {
              pPane.currentColorId = null;
            }
          }
        }
      }
      if (
        this.selectedBobbinId === removed.id ||
        this.selectedBobbinId === removed.pairedBobbinId
      ) {
        this.selectedBobbinId = null;
      }
      if (this.draggingBobbinId === removed.id) {
        this.draggingBobbinId = null;
      }
      return true;
    }

    /**
     * Evaluate nearest compatible connection-point links for the active shared bobbin preview.
     */
    updateAlignment(worldX, worldY, roseWindow, hoveredPane) {
      if (!roseWindow) {
        this.alignment = null;
        return null;
      }

      const selected = this.getSelectedBobbin();
      const tpl = selected || this.getActiveTemplate();
      const baseAngle = selected
        ? selected.rotation
        : hoveredPane
          ? hoveredPane.center.angle
          : Math.atan2(worldY, worldX);
      const previewAngle = selected ? selected.rotation : baseAngle + tpl.rotation;
      const anchorX = selected ? selected.x : hoveredPane ? hoveredPane.center.x : worldX;
      const anchorY = selected ? selected.y : hoveredPane ? hoveredPane.center.y : worldY;

      const pins = tpl.getWorldPins(anchorX, anchorY, previewAngle);
      const candidatePoints = hoveredPane
        ? hoveredPane.connectionPoints || []
        : roseWindow.getAllConnectionPoints(null, false);

      const maxDist = Config.bobbinSystem.connectRadius;
      const matches = [];

      pins.forEach((pin) => {
        let best = null;
        let bestDist = maxDist;
        for (let i = 0; i < candidatePoints.length; i++) {
          const sock = candidatePoints[i];
          const d = Math.hypot(sock.x - pin.x, sock.y - pin.y);
          if (d <= bestDist) {
            bestDist = d;
            best = sock;
          }
        }
        if (best) {
          matches.push({ pin, socket: best, distance: bestDist });
        }
      });

      this.alignment = {
        x: anchorX,
        y: anchorY,
        rotation: previewAngle,
        snapped: Boolean(hoveredPane),
        matches,
        mirroredPose: this.mirrorEnabled
          ? tpl.getMirroredPose(anchorX, anchorY, previewAngle)
          : null,
      };
      return this.alignment;
    }

    update(dt) {
      for (let i = 0; i < this.templates.length; i++) {
        this.templates[i].update(dt);
      }
      for (let i = 0; i < this.placedBobbins.length; i++) {
        this.placedBobbins[i].update(dt);
      }
    }

    getSummary() {
      const active = this.getActiveControlledBobbin();
      return {
        placedCount: this.placedBobbins.length,
        activeShapeId: active.shapeId,
        activeColorId: active.colorId,
        activeAngleDeg: active.getRotationDegrees(),
        mirrorEnabled: this.mirrorEnabled,
        activeMatches: this.alignment ? this.alignment.matches.length : 0,
        selectedBobbinId: this.selectedBobbinId,
        draggingBobbinId: this.draggingBobbinId,
        controlMode: this.controlMode,
        posX: Math.round(this.cursorPos.x),
        posY: Math.round(this.cursorPos.y),
      };
    }
  }

  KB.SharedShapes = SharedShapes;
  KB.ShapeOrder = ShapeOrder;
  KB.Bobbin = Bobbin;
  KB.BobbinSystem = BobbinSystem;
})(window);

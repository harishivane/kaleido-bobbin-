/**
 * Kaleido Bobbin — HTML5 Canvas Rendering System (Phase 2)
 *
 * Layered architectural pipeline:
 * 1. Backlit stone atelier backdrop & subtle corner spandrel tracery
 * 2. Cathedral rose window stone & lead base shadow
 * 3. Stained-glass panes (luminous radial gradients on Title / Source / Axis panes;
 *    frosted etched puzzle slots on Target panes during Playing)
 * 4. Lead came outlines with subtle beveled specular highlights
 * 5. Decorative outer borders (scalloped cusps, double brass trim, pearls, cabochons)
 * 6. Primary & secondary symmetry axes with compass finials (toggleable via A)
 * 7. Interactive puzzle-area hover, selection & mirrored-peer link arcs (toggleable via G)
 * 8. Central Kaleido Bobbin nestled inside the leaded oculus
 * 9. Ambient dust motes, vignette, and optional debug overlay
 */
(function (global) {
  "use strict";

  const KB = (global.KaleidoBobbin = global.KaleidoBobbin || {});
  const { Config, GameState } = KB;

  class Renderer {
    constructor(canvas, container) {
      if (!canvas) {
        throw new Error("KaleidoBobbin.Renderer requires a valid <canvas> element.");
      }
      this.canvas = canvas;
      this.container = container || canvas.parentElement;
      this.ctx = canvas.getContext("2d", {
        alpha: Config.canvas.alpha,
        desynchronized: Config.canvas.desynchronized,
      });

      if (!this.ctx) {
        throw new Error("Unable to initialize 2D canvas rendering context.");
      }

      this.width = Config.world.width;
      this.height = Config.world.height;
      this.dpr = 1;
      this.scale = 1;
      this.centerX = this.width / 2;
      this.centerY = this.height / 2;

      this.bgGradient = null;
      this.vignetteGradient = null;
      this.customLayers = [];
      this.showDebug = false;

      this.stats = {
        drawCalls: 0,
        lastRenderMs: 0,
      };

      this.resize();
    }

    addLayer(layerName, drawFn) {
      this.customLayers.push({ layerName, drawFn });
    }

    resize() {
      const rect = this.container
        ? this.container.getBoundingClientRect()
        : { width: window.innerWidth, height: window.innerHeight };

      const cssWidth = Math.max(320, Math.floor(rect.width));
      const cssHeight = Math.max(240, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, Config.canvas.maxDpr);

      this.width = cssWidth;
      this.height = cssHeight;
      this.dpr = dpr;
      this.centerX = cssWidth / 2;
      this.centerY = cssHeight / 2;

      const scaleX = cssWidth / Config.world.width;
      const scaleY = cssHeight / Config.world.height;
      this.scale = Math.min(scaleX, scaleY);

      this.canvas.width = Math.round(cssWidth * dpr);
      this.canvas.height = Math.round(cssHeight * dpr);
      this.canvas.style.width = cssWidth + "px";
      this.canvas.style.height = cssHeight + "px";

      this._rebuildCachedResources();
    }

    _rebuildCachedResources() {
      const ctx = this.ctx;
      const maxRadius = Math.hypot(this.centerX, this.centerY);
      const grad = ctx.createRadialGradient(
        this.centerX,
        this.centerY,
        maxRadius * 0.05,
        this.centerX,
        this.centerY,
        maxRadius
      );
      grad.addColorStop(0, Config.palette.bgCenter);
      grad.addColorStop(0.55, Config.palette.bgMid);
      grad.addColorStop(1, Config.palette.bgEdge);
      this.bgGradient = grad;

      const outer = Math.max(this.width, this.height) * 0.74;
      const inner = Math.min(this.width, this.height) * 0.3;
      const vig = ctx.createRadialGradient(
        this.centerX,
        this.centerY,
        inner,
        this.centerX,
        this.centerY,
        outer
      );
      vig.addColorStop(0, "rgba(0, 0, 0, 0)");
      vig.addColorStop(1, Config.palette.vignette);
      this.vignetteGradient = vig;
    }

    screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const localX = clientX - rect.left;
      const localY = clientY - rect.top;
      return {
        x: (localX - this.centerX) / this.scale,
        y: (localY - this.centerY) / this.scale,
      };
    }

    worldToScreen(worldX, worldY) {
      return {
        x: this.centerX + worldX * this.scale,
        y: this.centerY + worldY * this.scale,
      };
    }

    /**
     * Reusable radial symmetry helper kept for Phase 3 thread effects & overlays.
     */
    drawRadialSymmetry(segments, drawFn, mirror = true) {
      const ctx = this.ctx;
      const step = (Math.PI * 2) / segments;

      for (let i = 0; i < segments; i++) {
        ctx.save();
        ctx.rotate(i * step);
        drawFn(ctx, i, 1);
        ctx.restore();

        if (mirror) {
          ctx.save();
          ctx.rotate(i * step);
          ctx.scale(1, -1);
          drawFn(ctx, i, -1);
          ctx.restore();
        }
      }
    }

    render(engineState) {
      const startTs = performance.now();
      const ctx = this.ctx;
      this.stats.drawCalls = 0;

      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // 1. Screen-space backdrop + subtle corner stone tracery
      this._drawBackground(ctx);
      this._drawCornerSpandrels(ctx);

      // 2. Centered logical world coordinate space
      ctx.save();
      ctx.translate(this.centerX, this.centerY);
      ctx.scale(this.scale, this.scale);

      const roseWindow = engineState.world.roseWindow;
      const isTitleShowcase = engineState.state === GameState.TITLE || engineState.state === GameState.BOOT;
      const isVictory = engineState.state === GameState.GAME_OVER;

      this._drawWindowBacklight(ctx, engineState.time, isVictory);
      this._invokeCustomLayers("underlay", ctx, engineState);

      if (roseWindow) {
        // Gentle slow rotation on Title showcase & Victory celebration; upright during Playing
        const windowAngle = isTitleShowcase ? engineState.kaleido.angle : isVictory ? engineState.kaleido.angle * 0.4 : 0;
        ctx.save();
        ctx.rotate(windowAngle);

        this._drawWindowBed(ctx);
        this._drawStainedGlassPanes(ctx, roseWindow, engineState, isTitleShowcase || isVictory);
        this._drawInnerTraceryRings(ctx);
        this._drawDecorativeBorder(ctx, roseWindow);

        if (engineState.ui.showPuzzleGuides && !isTitleShowcase && !isVictory) {
          this._drawPuzzleZoneIndicators(
            ctx,
            roseWindow,
            engineState.time,
            engineState.ui.activeZoneId
          );
        }

        if (engineState.ui.showAxes && !isVictory) {
          this._drawSymmetryAxes(ctx, roseWindow, engineState, isTitleShowcase);
        }

        // Phase 6: matched symmetry arcs, completed zone shimmer & validation ripple
        const validationReport = engineState.world.validator ? engineState.world.validator.lastReport : null;
        if (!isTitleShowcase && validationReport) {
          this._drawValidationHighlights(ctx, roseWindow, validationReport, engineState);
        }

        if (!isTitleShowcase && !isVictory) {
          this._drawPaneInteractions(ctx, roseWindow, engineState);
        }

        // Phase 4/5: connection-point sockets, placed shared bobbins, and mirrored ghost preview
        const bobbinSystem = engineState.world.bobbinSystem;
        if (!isTitleShowcase && bobbinSystem) {
          if (bobbinSystem.showConnectionPoints && !isVictory) {
            this._drawPaneConnectionSockets(ctx, roseWindow, engineState);
          }
          this._drawPlacedBobbins(
            ctx,
            roseWindow,
            bobbinSystem,
            engineState.time,
            validationReport
          );
          const showPreview =
            engineState.state === GameState.PLAYING &&
            !engineState.ui.showInstructions &&
            !bobbinSystem.selectedBobbinId &&
            (engineState.input.pointer.inside || bobbinSystem.controlMode === "keyboard");
          if (showPreview) {
            this._drawActiveBobbinPreview(ctx, roseWindow, bobbinSystem, engineState);
          }
        }

        ctx.restore();
      }

      this._drawAmbientMotes(ctx, engineState);
      if (engineState.world.wind && !isTitleShowcase) {
        this._drawWindStreaks(ctx, engineState.world.wind);
      }
      this._invokeCustomLayers("entities", ctx, engineState);
      this._drawCenterBobbin(ctx, engineState);

      if (engineState.world.wind && !isTitleShowcase) {
        this._drawWindVane(ctx, engineState.world.wind);
      }

      const bs = engineState.world.bobbinSystem;
      const hoveringPlaced = bs && (bs.hoveredBobbinId || bs.draggingBobbinId);
      if (engineState.state === GameState.PLAYING && engineState.input.pointer.inside && !hoveringPlaced) {
        this._drawPointerReticle(ctx, engineState.input.pointer, engineState.time);
      }

      this._invokeCustomLayers("fx", ctx, engineState);
      ctx.restore();

      // 3. Vignette & optional debug overlay
      this._drawVignette(ctx);
      if (this.showDebug) {
        this._drawDebugOverlay(ctx, engineState);
      }

      this.stats.lastRenderMs = performance.now() - startTs;
    }

    _invokeCustomLayers(layerName, ctx, engineState) {
      for (let i = 0; i < this.customLayers.length; i++) {
        const entry = this.customLayers[i];
        if (entry.layerName === layerName) {
          ctx.save();
          entry.drawFn(ctx, engineState, this);
          ctx.restore();
          this.stats.drawCalls++;
        }
      }
    }

    _drawBackground(ctx) {
      ctx.fillStyle = this.bgGradient || Config.palette.bgMid;
      ctx.fillRect(0, 0, this.width, this.height);
      this.stats.drawCalls++;
    }

    /**
     * Delicate brass filigree arcs tucked into the four corners of the canvas.
     */
    _drawCornerSpandrels(ctx) {
      const w = this.width;
      const h = this.height;
      const arm = Math.min(w, h) * 0.16;
      const corners = [
        { x: 0, y: 0, sx: 1, sy: 1 },
        { x: w, y: 0, sx: -1, sy: 1 },
        { x: w, y: h, sx: -1, sy: -1 },
        { x: 0, y: h, sx: 1, sy: -1 },
      ];

      ctx.save();
      ctx.strokeStyle = "rgba(232, 197, 118, 0.16)";
      ctx.lineWidth = 1.25;

      corners.forEach((c) => {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.sx, c.sy);

        // Outer border arc
        ctx.beginPath();
        ctx.arc(0, 0, arm, 0, Math.PI / 2);
        ctx.stroke();

        // Inner concentric filigree arc
        ctx.beginPath();
        ctx.arc(0, 0, arm * 0.72, 0, Math.PI / 2);
        ctx.strokeStyle = "rgba(232, 197, 118, 0.1)";
        ctx.stroke();

        // Corner rosette bud
        ctx.fillStyle = "rgba(232, 197, 118, 0.22)";
        ctx.beginPath();
        ctx.arc(arm * 0.24, arm * 0.24, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      });

      ctx.restore();
      this.stats.drawCalls++;
    }

    /**
     * Warm sunlit cathedral aura radiating softly behind the rose window.
     */
    _drawWindowBacklight(ctx, time, isVictory = false) {
      const outer = Config.roseWindow.frameOuter;
      const pulse = 1 + Math.sin(time * (isVictory ? 1.8 : 0.9)) * (isVictory ? 0.06 : 0.03);

      ctx.save();
      const glow = ctx.createRadialGradient(0, 0, outer * 0.2, 0, 0, outer * (isVictory ? 1.42 : 1.26) * pulse);
      glow.addColorStop(0, isVictory ? "rgba(255, 232, 148, 0.3)" : "rgba(249, 227, 168, 0.14)");
      glow.addColorStop(0.55, isVictory ? "rgba(78, 205, 196, 0.18)" : "rgba(155, 114, 242, 0.1)");
      glow.addColorStop(0.84, isVictory ? "rgba(239, 111, 108, 0.1)" : "rgba(78, 205, 196, 0.05)");
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, outer * (isVictory ? 1.42 : 1.26) * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      this.stats.drawCalls++;
    }

    /**
     * Dark recessed lead & stone backing plate behind all glass cells.
     */
    _drawWindowBed(ctx) {
      const rw = Config.roseWindow;
      ctx.save();

      // Deep ambient drop shadow behind the stone frame
      ctx.beginPath();
      ctx.arc(0, 0, rw.frameOuter + 8, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(4, 2, 10, 0.58)";
      ctx.fill();

      // Dark lead bed holding the glass panes
      ctx.beginPath();
      ctx.arc(0, 0, rw.frameInner + 2, 0, Math.PI * 2);
      const bedGrad = ctx.createRadialGradient(0, 0, rw.oculusRadius * 0.6, 0, 0, rw.frameInner);
      bedGrad.addColorStop(0, "#1d1633");
      bedGrad.addColorStop(0.65, "#110d20");
      bedGrad.addColorStop(1, "#0a0714");
      ctx.fillStyle = bedGrad;
      ctx.fill();

      ctx.restore();
      this.stats.drawCalls++;
    }

    /**
     * Render every stained-glass pane with luminous jewel gradients or frosted puzzle slots.
     */
    _drawStainedGlassPanes(ctx, roseWindow, engineState, isTitleShowcase) {
      const { panes } = roseWindow;
      const rw = Config.roseWindow;
      const time = engineState.time;
      const activeZoneId = !isTitleShowcase ? engineState.ui.activeZoneId : null;

      for (let i = 0; i < panes.length; i++) {
        const pane = panes[i];
        const showLitGlass = isTitleShowcase || pane.role !== "target" || pane.currentColorId !== null;
        const zoneDim = activeZoneId && pane.ring !== activeZoneId ? 0.34 : 1.0;

        ctx.save();
        if (showLitGlass) {
          const colorId = isTitleShowcase
            ? pane.targetColorId
            : pane.currentColorId || pane.targetColorId;
          const color = roseWindow.getColorSpec(colorId);
          const shimmer = 0.92 + 0.08 * Math.sin(time * 1.4 + i * 0.7);

          const grad = ctx.createRadialGradient(
            pane.center.x * 0.86,
            pane.center.y * 0.86,
            2,
            pane.center.x,
            pane.center.y,
            pane.shapeRadius * 2.15
          );
          grad.addColorStop(0, color.core);
          grad.addColorStop(0.46, color.mid);
          grad.addColorStop(1, color.deep);

          ctx.globalAlpha = shimmer * zoneDim;
          ctx.fillStyle = grad;
          ctx.fill(pane.path);

          // Internal backlit specular crescent
          ctx.clip(pane.path);
          const spec = ctx.createLinearGradient(
            pane.center.x - pane.shapeRadius,
            pane.center.y - pane.shapeRadius,
            pane.center.x + pane.shapeRadius,
            pane.center.y + pane.shapeRadius
          );
          spec.addColorStop(0, "rgba(255, 252, 240, 0.28)");
          spec.addColorStop(0.38, "rgba(255, 252, 240, 0.04)");
          spec.addColorStop(1, "rgba(8, 4, 18, 0.24)");
          ctx.fillStyle = spec;
          ctx.fillRect(
            pane.center.x - pane.shapeRadius * 2.5,
            pane.center.y - pane.shapeRadius * 2.5,
            pane.shapeRadius * 5,
            pane.shapeRadius * 5
          );
        } else {
          // Frosted translucent puzzle slot awaiting bobbin thread color in later gameplay
          ctx.globalAlpha = zoneDim;
          const slotGrad = ctx.createRadialGradient(
            pane.center.x,
            pane.center.y,
            2,
            pane.center.x,
            pane.center.y,
            pane.shapeRadius * 2
          );
          slotGrad.addColorStop(0, "rgba(225, 218, 245, 0.14)");
          slotGrad.addColorStop(0.7, "rgba(95, 86, 130, 0.09)");
          slotGrad.addColorStop(1, "rgba(28, 22, 48, 0.26)");
          ctx.fillStyle = slotGrad;
          ctx.fill(pane.path);

          // Subtle diagonal leaded-glass etching inside unfilled puzzle slots
          ctx.clip(pane.path);
          ctx.strokeStyle = "rgba(232, 197, 118, 0.085)";
          ctx.lineWidth = 1;
          const r = pane.shapeRadius * 2.2;
          for (let d = -r * 2; d <= r * 2; d += 9) {
            ctx.beginPath();
            ctx.moveTo(pane.center.x + d - r, pane.center.y - r);
            ctx.lineTo(pane.center.x + d + r, pane.center.y + r);
            ctx.stroke();
          }
        }
        ctx.restore();

        // Dark cathedral lead came border + thin warm highlight
        const isZoneFocused = activeZoneId && pane.ring === activeZoneId;
        const zoneMeta = isZoneFocused ? roseWindow.getZoneMeta(pane.ring) : null;
        ctx.save();
        ctx.strokeStyle = Config.palette.leadCame;
        ctx.lineWidth = pane.ring === "inner" ? rw.fineLeadWidth + 1.2 : rw.leadWidth;
        ctx.lineJoin = "round";
        ctx.stroke(pane.path);

        ctx.strokeStyle = isZoneFocused && zoneMeta
          ? zoneMeta.accent
          : showLitGlass
            ? "rgba(255, 244, 214, 0.18)"
            : "rgba(232, 197, 118, 0.22)";
        ctx.lineWidth = isZoneFocused ? 1.8 : 0.9;
        ctx.globalAlpha = isZoneFocused ? 0.85 : zoneDim;
        ctx.stroke(pane.path);
        ctx.restore();
      }

      this.stats.drawCalls += panes.length;
    }

    /**
     * Slender brass mullions separating the inner collar, lancet, and crown rings.
     */
    _drawInnerTraceryRings(ctx) {
      const rw = Config.roseWindow;
      const rings = [
        { r: rw.oculusRadius + 2, w: 3.2, color: Config.palette.brass },
        { r: (rw.innerOuter + rw.lancetInner) / 2, w: 2.2, color: "rgba(232, 197, 118, 0.56)" },
        { r: (rw.lancetOuter + rw.crownInner) / 2, w: 2.4, color: "rgba(232, 197, 118, 0.62)" },
      ];

      ctx.save();
      rings.forEach((ring) => {
        // Recessed lead groove
        ctx.beginPath();
        ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
        ctx.strokeStyle = Config.palette.leadCame;
        ctx.lineWidth = ring.w + 3.2;
        ctx.stroke();

        // Gilded brass inlay fillet
        ctx.beginPath();
        ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = ring.w;
        ctx.stroke();
      });
      ctx.restore();
      this.stats.drawCalls += rings.length;
    }

    /**
     * Ornate outer stone & brass frame with inward cusps, pearl beads, and jewel cabochons.
     */
    _drawDecorativeBorder(ctx, roseWindow) {
      const rw = Config.roseWindow;
      const p = Config.palette;
      const midR = (rw.frameInner + rw.frameOuter) / 2;
      const bandW = rw.frameOuter - rw.frameInner;

      ctx.save();

      // Main beveled stone ring
      const stoneGrad = ctx.createRadialGradient(0, 0, rw.frameInner, 0, 0, rw.frameOuter);
      stoneGrad.addColorStop(0, p.stoneDark);
      stoneGrad.addColorStop(0.28, p.stoneLight);
      stoneGrad.addColorStop(0.66, p.stoneMid);
      stoneGrad.addColorStop(1, p.stoneDark);

      ctx.beginPath();
      ctx.arc(0, 0, midR, 0, Math.PI * 2);
      ctx.strokeStyle = stoneGrad;
      ctx.lineWidth = bandW;
      ctx.stroke();

      // Double gilded brass trim rings
      [rw.frameInner, rw.frameOuter].forEach((radius, idx) => {
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.strokeStyle = idx === 0 ? p.brassBright : p.brass;
        ctx.lineWidth = idx === 0 ? 2.4 : 2.8;
        ctx.stroke();
      });

      // Subtle inner brass hairline inside frame
      ctx.beginPath();
      ctx.arc(0, 0, rw.frameInner + 9, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(232, 197, 118, 0.25)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Inward scalloped gothic cusps along inner border rim
      roseWindow.border.cusps.forEach((cusp) => {
        ctx.save();
        ctx.translate(cusp.x, cusp.y);
        ctx.rotate(cusp.angle + Math.PI);
        const s = cusp.isMajor ? 7.5 : 4.5;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.72);
        ctx.quadraticCurveTo(s * 0.7, 0, s, 0);
        ctx.quadraticCurveTo(s * 0.7, 0, 0, s * 0.72);
        ctx.closePath();
        ctx.fillStyle = cusp.isMajor ? p.brass : "rgba(232, 197, 118, 0.58)";
        ctx.fill();
        ctx.restore();
      });

      // Beaded pearl rim
      ctx.fillStyle = "rgba(247, 241, 227, 0.62)";
      roseWindow.border.pearls.forEach((pearl) => {
        if (pearl.skip) return;
        ctx.beginPath();
        ctx.arc(pearl.x, pearl.y, 1.55, 0, Math.PI * 2);
        ctx.fill();
      });

      // Alternating diamond cabochon jewels set into the stone band
      roseWindow.border.cabochons.forEach((cab) => {
        const spec = roseWindow.getColorSpec(cab.colorId);
        const r = cab.isMajor ? 6.2 : 4.4;
        ctx.save();
        ctx.translate(cab.x, cab.y);
        ctx.rotate(cab.angle + Math.PI / 4);

        // Brass bezel setting
        ctx.fillStyle = p.brassDeep;
        ctx.strokeStyle = p.brassBright;
        ctx.lineWidth = 1;
        ctx.fillRect(-r - 1.5, -r - 1.5, (r + 1.5) * 2, (r + 1.5) * 2);
        ctx.strokeRect(-r - 1.5, -r - 1.5, (r + 1.5) * 2, (r + 1.5) * 2);

        // Jewel facet
        ctx.fillStyle = cab.isMajor ? spec.core : p.brass;
        ctx.fillRect(-r * 0.75, -r * 0.75, r * 1.5, r * 1.5);
        ctx.restore();
      });

      ctx.restore();
      this.stats.drawCalls += 5;
    }

    /**
     * Draw clear primary reflection axis & secondary radial fold axes.
     */
    _drawSymmetryAxes(ctx, roseWindow, engineState, isTitleShowcase) {
      const rw = Config.roseWindow;
      const extent = rw.frameOuter + 24;
      const innerStart = rw.oculusRadius + 4;

      ctx.save();
      roseWindow.axes.forEach((axis) => {
        const isMirror = axis.type === "mirror";
        const isCardinal = axis.type === "cardinal";
        const cos = Math.cos(axis.angle);
        const sin = Math.sin(axis.angle);

        ctx.save();
        if (isMirror) {
          ctx.strokeStyle = isTitleShowcase
            ? "rgba(249, 227, 168, 0.45)"
            : Config.palette.axisPrimary;
          ctx.lineWidth = isTitleShowcase ? 1.5 : 2.2;
          ctx.setLineDash([10, 6]);
        } else if (isCardinal) {
          ctx.strokeStyle = "rgba(232, 197, 118, 0.36)";
          ctx.lineWidth = 1.25;
          ctx.setLineDash([6, 8]);
        } else {
          ctx.strokeStyle = Config.palette.axisSecondary;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 7]);
        }

        // Draw opposite rays from the oculus outward past the decorative rim
        ctx.beginPath();
        ctx.moveTo(cos * innerStart, sin * innerStart);
        ctx.lineTo(cos * extent, sin * extent);
        ctx.moveTo(-cos * innerStart, -sin * innerStart);
        ctx.lineTo(-cos * extent, -sin * extent);
        ctx.stroke();
        ctx.setLineDash([]);

        // Compass diamond finials on primary mirror axis
        if (isMirror) {
          [1, -1].forEach((dir) => {
            const fx = cos * (extent + 2) * dir;
            const fy = sin * (extent + 2) * dir;
            ctx.save();
            ctx.translate(fx, fy);
            ctx.rotate(Math.PI / 4);
            ctx.fillStyle = Config.palette.brassBright;
            ctx.strokeStyle = Config.palette.leadCame;
            ctx.lineWidth = 1.2;
            ctx.fillRect(-5, -5, 10, 10);
            ctx.strokeRect(-5, -5, 10, 10);
            ctx.restore();
          });
        }
        ctx.restore();
      });

      // Subtle side badges in PLAYING mode showing Pattern vs Puzzle zone sides
      if (!isTitleShowcase) {
        ctx.save();
        ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const badgeY = -rw.frameOuter - 20;

        ctx.fillStyle = "rgba(249, 227, 168, 0.78)";
        ctx.fillText("PATTERN SIDE", -175, badgeY);

        ctx.fillStyle = "rgba(142, 244, 234, 0.85)";
        ctx.fillText("PUZZLE SLOTS", 175, badgeY);
        ctx.restore();
      }

      ctx.restore();
      this.stats.drawCalls += roseWindow.axes.length;
    }

    /**
     * Draw zone-coded dashed target rings & Roman numeral slot marks (I–IV).
     */
    _drawPuzzleZoneIndicators(ctx, roseWindow, time, activeZoneId) {
      const pulse = 0.55 + 0.45 * Math.sin(time * 2.2);

      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let i = 0; i < roseWindow.panes.length; i++) {
        const pane = roseWindow.panes[i];
        if (pane.role !== "target" || pane.currentColorId !== null) continue;

        const zone = roseWindow.getZoneMeta(pane.ring);
        const isFocused = activeZoneId && pane.ring === activeZoneId;
        const dim = activeZoneId && !isFocused ? 0.25 : 1.0;
        const accent = zone ? zone.accent : Config.palette.brass;
        const markerR = Math.min(10, Math.max(7, pane.shapeRadius * 0.52));

        ctx.save();
        ctx.globalAlpha = dim * (0.62 + pulse * 0.34);

        // Soft tinted disc behind the zone numeral
        ctx.fillStyle = isFocused ? accent : "rgba(20, 16, 36, 0.55)";
        ctx.beginPath();
        ctx.arc(pane.center.x, pane.center.y, markerR, 0, Math.PI * 2);
        ctx.fill();

        // Dashed zone-coded rim
        ctx.strokeStyle = accent;
        ctx.lineWidth = isFocused ? 1.5 : 1;
        ctx.setLineDash([2.5, 2.5]);
        ctx.beginPath();
        ctx.arc(pane.center.x, pane.center.y, markerR + 1.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Roman numeral zone badge (I, II, III, IV)
        if (zone) {
          ctx.font = '700 8px Georgia, "Times New Roman", serif';
          ctx.fillStyle = isFocused ? "#141024" : accent;
          ctx.fillText(zone.code, pane.center.x, pane.center.y + 0.5);
        }
        ctx.restore();
      }
      ctx.restore();
      this.stats.drawCalls++;
    }

    /**
     * Highlight hovered or selected puzzle pane along with its mirrored symmetry peer(s).
     */
    _drawPaneInteractions(ctx, roseWindow, engineState) {
      const activeId = engineState.ui.hoveredPaneId || engineState.ui.selectedPaneId;
      if (!activeId) return;

      const pane = roseWindow.getPaneById(activeId);
      if (!pane) return;

      const peers = roseWindow.getSymmetricPeers(pane);
      const pulse = 0.65 + 0.35 * Math.sin(engineState.time * 5);

      ctx.save();

      // Draw subtle glowing arc connecting the pane to its mirrored partner(s)
      peers.forEach((peer) => {
        ctx.save();
        ctx.strokeStyle = `rgba(142, 244, 234, ${0.42 + pulse * 0.3})`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(pane.center.x, pane.center.y);
        ctx.lineTo(peer.center.x, peer.center.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Peer highlight outline
        ctx.strokeStyle = Config.palette.puzzleTargetPulse;
        ctx.lineWidth = 2.6;
        ctx.stroke(peer.path);

        ctx.fillStyle = "rgba(142, 244, 234, 0.14)";
        ctx.fill(peer.path);
        ctx.restore();
      });

      // Active hovered/selected pane glow
      ctx.strokeStyle = Config.palette.brassBright;
      ctx.lineWidth = 3;
      ctx.shadowColor = "rgba(249, 227, 168, 0.7)";
      ctx.shadowBlur = 10;
      ctx.stroke(pane.path);
      ctx.shadowBlur = 0;

      ctx.restore();
      this.stats.drawCalls += 1 + peers.length;
    }

    /**
     * Draw brass connection-point eyelets around rose window panes (Phase 4).
     */
    _drawPaneConnectionSockets(ctx, roseWindow, engineState) {
      const activeZoneId = engineState.ui.activeZoneId;
      const hoveredId = engineState.ui.hoveredPaneId;
      const sr = Config.bobbinSystem.socketRadius;

      ctx.save();
      for (let i = 0; i < roseWindow.panes.length; i++) {
        const pane = roseWindow.panes[i];
        if (activeZoneId && pane.ring !== activeZoneId && pane.id !== hoveredId) continue;

        const isHovered = pane.id === hoveredId;
        const pts = pane.connectionPoints || [];
        for (let j = 0; j < pts.length; j++) {
          const pt = pts[j];
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, isHovered ? sr * 1.15 : sr * 0.68, 0, Math.PI * 2);
          ctx.fillStyle = isHovered ? "rgba(20, 16, 36, 0.92)" : "rgba(20, 16, 36, 0.68)";
          ctx.fill();
          ctx.lineWidth = isHovered ? 1.5 : 0.9;
          ctx.strokeStyle = isHovered
            ? "#4ecdc4"
            : pane.role === "target"
              ? "rgba(232, 197, 118, 0.58)"
              : "rgba(232, 197, 118, 0.34)";
          ctx.stroke();
        }
      }
      ctx.restore();
      this.stats.drawCalls++;
    }

    /**
     * Render a single shared bobbin shape with jewel fill, brass frame, axle pin, and connection pins.
     */
    _drawBobbinShape(ctx, bobbin, roseWindow, x, y, rotation, opts = {}) {
      const alpha = opts.alpha !== undefined ? opts.alpha : 1;
      const isGhost = Boolean(opts.ghost);
      const isMirror = Boolean(opts.isMirror);
      const isDragged = Boolean(opts.dragged);
      const showPins = opts.showPins !== false;
      const scale = isDragged ? 1.09 : 1;
      const color = roseWindow.getColorSpec(bobbin.colorId);
      const r = bobbin.radius;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      if (scale !== 1) ctx.scale(scale, scale);
      ctx.rotate(rotation);

      // Soft backlit aura behind placed/active bobbins (elevated shadow while dragged)
      if (!isGhost) {
        ctx.shadowColor = isDragged ? "rgba(0, 0, 0, 0.72)" : color.glow;
        ctx.shadowBlur = isDragged ? 18 : 10;
        if (isDragged) ctx.shadowOffsetY = 6;
      }

      // Build reusable shape path
      bobbin.shape.buildPath(ctx, r);

      const grad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, 2, 0, 0, r * 1.25);
      grad.addColorStop(0, color.core);
      grad.addColorStop(0.55, color.mid);
      grad.addColorStop(1, color.deep);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.shadowBlur = 0;

      // Brass/lead rim stroke (dashed teal outline for mirrored preview twin)
      if (isGhost && isMirror) {
        ctx.strokeStyle = "#8ef4ea";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = isGhost ? "#f9e3a8" : "#0e0a1a";
        ctx.lineWidth = isGhost ? 2 : 3;
        ctx.stroke();

        ctx.strokeStyle = isGhost ? "rgba(249, 227, 168, 0.45)" : "#e8c576";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Delicate internal symmetry axis notch showing rotation orientation (+X forward)
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.62, 0);
      ctx.strokeStyle = "rgba(255, 248, 228, 0.72)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Tiny direction arrowhead on the +X leading edge
      ctx.fillStyle = "#f9e3a8";
      ctx.beginPath();
      ctx.arc(r * 0.64, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Center bobbin eyelet pin
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#e8c576";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fillStyle = "#141024";
      ctx.fill();

      ctx.restore();

      // Draw world-space connection pins around perimeter
      if (showPins) {
        const pins = bobbin.getWorldPins(x, y, rotation);
        const pr = Config.bobbinSystem.pinRadius;
        ctx.save();
        ctx.globalAlpha = alpha;
        for (let i = 0; i < pins.length; i++) {
          const pin = pins[i];
          ctx.beginPath();
          ctx.arc(pin.x, pin.y, pr, 0, Math.PI * 2);
          ctx.fillStyle = pin.role === "outer" ? "#f9e3a8" : pin.role === "inner" ? "#ef6f6c" : "#4ecdc4";
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = "#0e0a1a";
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    /**
     * Phase 6: Highlight matched symmetry arcs, completed zone rings, and validation sweep pulse.
     */
    _drawValidationHighlights(ctx, roseWindow, report, engineState) {
      const time = engineState.time;
      const rw = Config.roseWindow;
      const pulse = 0.55 + 0.45 * Math.sin(time * 2.6);

      ctx.save();

      // Completed zone gilded shimmer halos
      if (report.completedZones && report.completedZones.length > 0) {
        const ringRadii = {
          inner: (rw.innerInner + rw.innerOuter) / 2,
          lancet: (rw.lancetInner + rw.lancetOuter) / 2,
          medallion: (rw.crownInner + rw.crownOuter) / 2,
          crown: (rw.crownInner + rw.crownOuter) / 2,
        };
        report.completedZones.forEach((zoneId) => {
          const meta = roseWindow.getZoneMeta(zoneId);
          const r = ringRadii[zoneId];
          if (!r) return;
          ctx.save();
          ctx.strokeStyle = meta ? meta.accent : "#f9e3a8";
          ctx.globalAlpha = 0.18 + pulse * 0.18;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        });
      }

      // Shimmering symmetry arcs linking matched target slots to their mirror source panes
      const pairs = report.matchedPairs || [];
      for (let i = 0; i < pairs.length; i++) {
        const pair = pairs[i];
        const color = roseWindow.getColorSpec(pair.colorId);
        const midX = 0;
        const midY = pair.from.y - 12 * Math.sign(pair.from.y || -1);

        ctx.save();
        ctx.strokeStyle = color.core;
        ctx.globalAlpha = 0.24 + pulse * 0.16;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(pair.from.x, pair.from.y);
        ctx.quadraticCurveTo(midX, midY, pair.to.x, pair.to.y);
        ctx.stroke();
        ctx.restore();
      }

      // Highlight validation status outlines on target slots
      const slots = report.slots || [];
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        if (slot.status === "empty") continue;
        const pane = roseWindow.getPaneById(slot.paneId);
        if (!pane) continue;

        ctx.save();
        if (slot.status === "matched") {
          ctx.strokeStyle = "#4ecdc4";
          ctx.lineWidth = 2.2;
          ctx.globalAlpha = 0.55 + pulse * 0.35;
          ctx.stroke(pane.path);
        } else if (slot.status === "misaligned") {
          ctx.strokeStyle = "#f3c669";
          ctx.lineWidth = 2.4;
          ctx.setLineDash([5, 4]);
          ctx.globalAlpha = 0.72 + pulse * 0.26;
          ctx.stroke(pane.path);
          ctx.setLineDash([]);
        } else if (slot.status === "mismatch") {
          ctx.strokeStyle = "#ef6f6c";
          ctx.lineWidth = 2.5;
          ctx.setLineDash([3, 3]);
          ctx.globalAlpha = 0.75 + pulse * 0.24;
          ctx.stroke(pane.path);
          ctx.setLineDash([]);
        }
        ctx.restore();
      }

      // Outward gold validation sweep ripple triggered by V / Check button
      if (engineState.ui.validationPulse > 0) {
        const t = 1 - engineState.ui.validationPulse;
        const rippleR = rw.oculusRadius + t * (rw.frameOuter - rw.oculusRadius + 24);
        ctx.save();
        ctx.strokeStyle = report.complete ? "#8ef4ea" : "#f9e3a8";
        ctx.globalAlpha = engineState.ui.validationPulse * 0.85;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, rippleR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
      this.stats.drawCalls++;
    }

    /**
     * Draw all user-placed shared bobbins, validation diagnostics, and silk link lines.
     */
    _drawPlacedBobbins(ctx, roseWindow, bobbinSystem, time, validationReport = null) {
      const list = bobbinSystem.placedBobbins;
      if (!list.length) return;

      // Subtle shimmering link between paired mirror twins
      const drawnPairs = new Set();
      const pulse = 0.55 + 0.45 * Math.sin(time * 2.4);
      ctx.save();
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (!b.pairedBobbinId) continue;
        const pairKey = b.id < b.pairedBobbinId ? `${b.id}|${b.pairedBobbinId}` : `${b.pairedBobbinId}|${b.id}`;
        if (drawnPairs.has(pairKey)) continue;
        drawnPairs.add(pairKey);

        const twin = list.find((item) => item.id === b.pairedBobbinId);
        if (!twin) continue;

        ctx.strokeStyle = `rgba(142, 244, 234, ${0.18 + pulse * 0.2})`;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(twin.x, twin.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();

      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        const isSelected = bobbinSystem.selectedBobbinId === b.id;
        const isDragged = bobbinSystem.draggingBobbinId === b.id;
        const isHovered = bobbinSystem.hoveredBobbinId === b.id;
        const isTwinOfSelected =
          bobbinSystem.selectedBobbinId &&
          b.pairedBobbinId === bobbinSystem.selectedBobbinId;

        // Selection halo & cardinal move ticks for active movable bobbin
        if (isSelected || isTwinOfSelected) {
          const haloR = b.radius + 9 + Math.sin(time * 4.5) * 1.6;
          ctx.save();
          ctx.strokeStyle = isSelected ? "#f9e3a8" : "#8ef4ea";
          ctx.lineWidth = isSelected ? 2 : 1.5;
          ctx.setLineDash(isSelected ? [6, 4] : [4, 5]);
          ctx.beginPath();
          ctx.arc(b.x, b.y, haloR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          if (isSelected) {
            // Subtle directional motion chevrons indicating WASD / Arrow movement
            ctx.fillStyle = "#f9e3a8";
            for (let d = 0; d < 4; d++) {
              const a = (d * Math.PI) / 2;
              const tx = b.x + Math.cos(a) * (haloR + 5);
              const ty = b.y + Math.sin(a) * (haloR + 5);
              ctx.beginPath();
              ctx.arc(tx, ty, 1.9, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        } else if (isHovered) {
          ctx.save();
          ctx.strokeStyle = "rgba(249, 227, 168, 0.55)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius + 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        this._drawBobbinShape(ctx, b, roseWindow, b.x, b.y, b.rotation, {
          alpha: isDragged ? 0.98 : 0.94,
          ghost: false,
          dragged: isDragged,
          showPins: bobbinSystem.showConnectionPoints,
        });

        // Phase 6 per-bobbin alignment badge / rotation correction arc
        const vStatus = validationReport ? validationReport.bobbinStatusById.get(b.id) : null;
        if (vStatus && vStatus.status === "matched") {
          ctx.save();
          ctx.fillStyle = "#8ef4ea";
          ctx.strokeStyle = "#0e0a1a";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(b.x + b.radius * 0.56, b.y - b.radius * 0.56, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else if (vStatus && vStatus.status === "misaligned") {
          ctx.save();
          const pulse = 0.65 + 0.35 * Math.sin(time * 5);
          ctx.strokeStyle = `rgba(243, 198, 105, ${pulse})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius + 5, -Math.PI * 0.7, Math.PI * 0.15);
          ctx.stroke();
          ctx.restore();
        } else if (vStatus && vStatus.status === "mismatch") {
          ctx.save();
          const pulse = 0.65 + 0.35 * Math.sin(time * 5.2);
          const bx = b.x + b.radius * 0.58;
          const by = b.y - b.radius * 0.58;
          ctx.fillStyle = `rgba(239, 111, 108, ${pulse})`;
          ctx.strokeStyle = "#0e0a1a";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(bx, by, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(bx - 2.2, by - 2.2);
          ctx.lineTo(bx + 2.2, by + 2.2);
          ctx.moveTo(bx + 2.2, by - 2.2);
          ctx.lineTo(bx - 2.2, by + 2.2);
          ctx.stroke();
          ctx.restore();
        }
      }
      this.stats.drawCalls += list.length;
    }

    /**
     * Draw active shared bobbin preview, mirrored twin preview, and live connection-point tethers.
     */
    _drawActiveBobbinPreview(ctx, roseWindow, bobbinSystem, engineState) {
      const align = bobbinSystem.alignment;
      if (!align) return;

      const tpl = bobbinSystem.getActiveTemplate();
      const showPins = bobbinSystem.showConnectionPoints;

      // Show ghost when keyboard-piloting anywhere, or when mouse pointer is near the rose window
      if (bobbinSystem.controlMode === "mouse") {
        const dist = Math.hypot(engineState.input.pointer.worldX, engineState.input.pointer.worldY);
        if (dist > Config.roseWindow.frameOuter + 28) return;
      }

      // Draw silk alignment tether lines for matched connection points
      if (showPins && align.matches.length > 0) {
        ctx.save();
        for (let i = 0; i < align.matches.length; i++) {
          const m = align.matches[i];
          ctx.strokeStyle = "rgba(142, 244, 234, 0.9)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(m.pin.x, m.pin.y);
          ctx.lineTo(m.socket.x, m.socket.y);
          ctx.stroke();

          ctx.fillStyle = "#8ef4ea";
          ctx.beginPath();
          ctx.arc(m.socket.x, m.socket.y, 4.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw mirrored twin ghost across the vertical symmetry axis
      if (align.mirroredPose) {
        const mp = align.mirroredPose;
        ctx.save();
        ctx.strokeStyle = "rgba(142, 244, 234, 0.34)";
        ctx.lineWidth = 1.25;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(align.x, align.y);
        ctx.lineTo(mp.x, mp.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        this._drawBobbinShape(ctx, tpl, roseWindow, mp.x, mp.y, mp.rotation, {
          alpha: align.snapped ? 0.68 : 0.42,
          ghost: true,
          isMirror: true,
          showPins,
        });
      }

      // Draw primary active shared bobbin ghost
      this._drawBobbinShape(ctx, tpl, roseWindow, align.x, align.y, align.rotation, {
        alpha: align.snapped ? 0.86 : 0.56,
        ghost: true,
        isMirror: false,
        showPins,
      });

      this.stats.drawCalls += 2;
    }

    _drawWindStreaks(ctx, wind) {
      if (!wind.enabled) return;
      const cos = Math.cos(wind.angle);
      const sin = Math.sin(wind.angle);

      ctx.save();
      ctx.lineCap = "round";
      for (let i = 0; i < wind.streaks.length; i++) {
        const s = wind.streaks[i];
        ctx.strokeStyle = `rgba(142, 244, 234, ${s.alpha * Math.min(1, wind.effectiveStrength)})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - cos * s.length, s.y - sin * s.length);
        ctx.stroke();
      }
      ctx.restore();
      this.stats.drawCalls++;
    }

    /**
     * Brass & teal Wind Direction Vane displayed on the upper-right arena rim.
     */
    _drawWindVane(ctx, wind) {
      const vx = 258;
      const vy = -258;
      const r = 24;

      ctx.save();
      ctx.translate(vx, vy);

      // Outer compass bezel
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(16, 12, 30, 0.78)";
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = wind.enabled ? "rgba(142, 244, 234, 0.65)" : "rgba(232, 197, 118, 0.3)";
      ctx.stroke();

      // Strength arc
      if (wind.enabled) {
        ctx.beginPath();
        ctx.arc(0, 0, r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, wind.effectiveStrength));
        ctx.strokeStyle = "rgba(249, 227, 168, 0.7)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Rotating wind arrow
      ctx.save();
      ctx.rotate(wind.angle);
      ctx.strokeStyle = wind.enabled ? "#8ef4ea" : "rgba(191, 182, 212, 0.45)";
      ctx.fillStyle = wind.enabled ? "#8ef4ea" : "rgba(191, 182, 212, 0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();

      // Arrowhead
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(5, -4.5);
      ctx.lineTo(5, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Label below vane
      const tideColor = wind.tidePhase === "FLOOD" ? "#8ef4ea" : "#f3c669";
      ctx.font = '700 9px "Cascadia Code", "Consolas", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillStyle = wind.enabled ? tideColor : "rgba(191, 182, 212, 0.6)";
      ctx.fillText(
        wind.enabled ? `${wind.tidePhase} ${wind.getDirectionDegrees()}°` : "WIND OFF",
        0,
        r + 5
      );

      ctx.restore();
      this.stats.drawCalls++;
    }

    _drawAmbientMotes(ctx, engineState) {
      const motes = engineState.world.motes;
      ctx.save();
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const x = Math.cos(m.angle) * m.radius;
        const y = Math.sin(m.angle) * m.radius;
        const twinkle = 0.5 + 0.5 * Math.sin(engineState.time * m.twinkleSpeed + m.phase);
        ctx.globalAlpha = m.alpha * (0.4 + 0.6 * twinkle);
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(x, y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      this.stats.drawCalls++;
    }

    /**
     * Central tactile bobbin spindle nestled in the rose window oculus.
     */
    _drawCenterBobbin(ctx, engineState) {
      const r = Config.world.bobbinRadius;
      const spin = engineState.time * 0.45;

      ctx.save();
      ctx.rotate(spin);

      // Soft warm glow from oculus core
      const halo = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.6);
      halo.addColorStop(0, "rgba(249, 227, 168, 0.28)");
      halo.addColorStop(0.6, "rgba(155, 114, 242, 0.08)");
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
      ctx.fill();

      // Outer brass flange
      const flangeGrad = ctx.createLinearGradient(-r, -r, r, r);
      flangeGrad.addColorStop(0, "#fae4a8");
      flangeGrad.addColorStop(0.5, "#d8a855");
      flangeGrad.addColorStop(1, "#8e6224");

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = "#19122d";
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = flangeGrad;
      ctx.stroke();

      // Wound stained-glass silk wraps around core
      const colors = Config.stainedGlass;
      const slice = (Math.PI * 2) / colors.length;
      for (let i = 0; i < colors.length; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.67, i * slice + 0.09, (i + 1) * slice - 0.09);
        ctx.strokeStyle = colors[i].mid;
        ctx.lineWidth = 8;
        ctx.lineCap = "round";
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, r * 0.67, i * slice + 0.18, (i + 1) * slice - 0.28);
        ctx.strokeStyle = colors[i].core;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // Inner brass spokes
      ctx.strokeStyle = "rgba(247, 241, 227, 0.45)";
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
        ctx.lineTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6));
        ctx.stroke();
      }

      // Center axle pin
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fillStyle = flangeGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#141024";
      ctx.fill();

      ctx.restore();
      this.stats.drawCalls++;
    }

    _drawPointerReticle(ctx, pointer, time) {
      const ringRadius = 9 + Math.sin(time * 5) * 1.2;
      ctx.save();
      ctx.strokeStyle = "rgba(249, 227, 168, 0.8)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pointer.worldX, pointer.worldY, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = Config.palette.ivory;
      ctx.beginPath();
      ctx.arc(pointer.worldX, pointer.worldY, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      this.stats.drawCalls++;
    }

    _drawVignette(ctx) {
      ctx.fillStyle = this.vignetteGradient || Config.palette.vignette;
      ctx.fillRect(0, 0, this.width, this.height);
      this.stats.drawCalls++;
    }

    _drawDebugOverlay(ctx, engineState) {
      const padding = 14;
      const rw = engineState.world.roseWindow;
      const bs = engineState.world.bobbinSystem;
      const vr = engineState.world.validator ? engineState.world.validator.lastReport : null;
      const ws = engineState.world.wind ? engineState.world.wind.getSummary() : null;
      const bSummary = bs ? bs.getSummary() : { placedCount: 0, activeShapeId: "-", activeAngleDeg: 0, activeMatches: 0 };
      const hovered = rw && engineState.ui.hoveredPaneId
        ? rw.getPaneById(engineState.ui.hoveredPaneId)
        : null;

      const lines = [
        `STATE   : ${engineState.state}`,
        `FPS     : ${engineState.metrics.fps.toFixed(1)}`,
        `RENDER  : ${this.stats.lastRenderMs.toFixed(2)} ms`,
        `VALID   : ${vr ? `${vr.matchedCount}/${vr.totalTargets} (${vr.percent}%)` : "-"}`,
        `WIND    : ${ws ? (ws.enabled ? `${ws.tidePhase} ${ws.tideRemaining}s · ${ws.angleDeg}° @ ${ws.strengthPct}%` : "OFF") : "-"}`,
        `BOBBIN  : ${bSummary.activeShapeId} @ ${bSummary.activeAngleDeg}° (${bSummary.controlMode})`,
        `PLACED  : ${bSummary.placedCount} | LINKS: ${bSummary.activeMatches}`,
        `HOVER   : ${hovered ? `${hovered.id} [${hovered.role}]` : "none"}`,
        `DRAWS   : ${this.stats.drawCalls}`,
      ];

      ctx.save();
      ctx.font = '12px "Cascadia Code", "Consolas", monospace';
      const lineHeight = 17;
      const boxW = 284;
      const boxH = lines.length * lineHeight + padding * 2 - 4;
      const x = 16;
      const y = this.height - boxH - 16;

      ctx.fillStyle = "rgba(12, 9, 24, 0.86)";
      ctx.strokeStyle = "rgba(78, 205, 196, 0.48)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x, y, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#4ecdc4";
      ctx.textBaseline = "top";
      lines.forEach((line, i) => {
        ctx.fillText(line, x + padding, y + padding + i * lineHeight);
      });
      ctx.restore();
    }
  }

  KB.Renderer = Renderer;
})(window);

/**
 * Kaleido Bobbin — HTML5 Canvas Rendering System (Phase 1)
 *
 * Responsibilities:
 * - DPR-aware canvas sizing & responsive viewport fit
 * - Logical world <-> screen coordinate transforms (world origin 0,0 at center)
 * - Layered rendering pipeline (background, loom guides, kaleidoscope, entities, fx, debug)
 * - Reusable radial symmetry helper for Kaleidoscope thread art
 * - Procedural centerpiece bobbin & rosette rendered live across states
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

      // Viewport metrics (CSS pixels, physical pixels, world scale)
      this.width = Config.world.width;
      this.height = Config.world.height;
      this.dpr = 1;
      this.scale = 1;
      this.centerX = this.width / 2;
      this.centerY = this.height / 2;

      // Cached background gradient rebuilt only on resize
      this.bgGradient = null;

      // Registered render layers for Phase 2+ extensibility
      this.customLayers = [];

      // Debug overlay state
      this.showDebug = false;

      // Last frame stats
      this.stats = {
        drawCalls: 0,
        lastRenderMs: 0,
      };

      this.resize();
    }

    /**
     * Register a custom world-space render callback.
     * layerName: 'underlay' | 'entities' | 'fx'
     */
    addLayer(layerName, drawFn) {
      this.customLayers.push({ layerName, drawFn });
    }

    /**
     * Fit the canvas to its container at capped devicePixelRatio for sharp HiDPI output.
     */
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

      // Maintain uniform aspect ratio inside the logical reference box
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
        maxRadius * 0.04,
        this.centerX,
        this.centerY,
        maxRadius
      );
      grad.addColorStop(0, Config.palette.bgCenter);
      grad.addColorStop(0.54, Config.palette.bgMid);
      grad.addColorStop(1, Config.palette.bgEdge);
      this.bgGradient = grad;
    }

    /**
     * Convert CSS pixel coordinates relative to canvas into logical world coordinates.
     */
    screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const localX = clientX - rect.left;
      const localY = clientY - rect.top;
      return {
        x: (localX - this.centerX) / this.scale,
        y: (localY - this.centerY) / this.scale,
      };
    }

    /**
     * Convert logical world coordinates into CSS pixel coordinates on the canvas.
     */
    worldToScreen(worldX, worldY) {
      return {
        x: this.centerX + worldX * this.scale,
        y: this.centerY + worldY * this.scale,
      };
    }

    /**
     * Execute drawFn across evenly spaced radial symmetry wedges (with optional mirror).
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

    /**
     * Main frame render entrypoint called by GameEngine each animation frame.
     */
    render(engineState) {
      const startTs = performance.now();
      const ctx = this.ctx;
      this.stats.drawCalls = 0;

      // Reset transform to CSS pixel space scaled by DPR
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // 1. Screen-space backdrop
      this._drawBackground(ctx);

      // 2. Enter centered logical world coordinate space
      ctx.save();
      ctx.translate(this.centerX, this.centerY);
      ctx.scale(this.scale, this.scale);

      this._drawLoomGuides(ctx, engineState);
      this._invokeCustomLayers("underlay", ctx, engineState);

      this._drawAmbientMotes(ctx, engineState);
      this._drawKaleidoRosette(ctx, engineState);

      this._invokeCustomLayers("entities", ctx, engineState);

      this._drawCenterBobbin(ctx, engineState);

      if (engineState.state === GameState.PLAYING && engineState.input.pointer.inside) {
        this._drawPointerReticle(ctx, engineState.input.pointer, engineState.time);
      }

      this._invokeCustomLayers("fx", ctx, engineState);
      ctx.restore();

      // 3. Screen-space vignette & optional debug overlay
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

    _drawVignette(ctx) {
      const outer = Math.max(this.width, this.height) * 0.72;
      const inner = Math.min(this.width, this.height) * 0.28;
      const grad = ctx.createRadialGradient(
        this.centerX,
        this.centerY,
        inner,
        this.centerX,
        this.centerY,
        outer
      );
      grad.addColorStop(0, "rgba(0, 0, 0, 0)");
      grad.addColorStop(1, Config.palette.vignette);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
      this.stats.drawCalls++;
    }

    _drawLoomGuides(ctx, engineState) {
      const { arenaRadius, innerRingRadius } = Config.world;
      const segments = engineState.kaleido.segments;

      ctx.save();

      // Radial spoke guidelines
      ctx.strokeStyle = Config.palette.brassFaint;
      ctx.lineWidth = 1;
      for (let i = 0; i < segments; i++) {
        const angle = (i / segments) * Math.PI * 2 + engineState.kaleido.angle * 0.12;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * innerRingRadius, Math.sin(angle) * innerRingRadius);
        ctx.lineTo(Math.cos(angle) * arenaRadius, Math.sin(angle) * arenaRadius);
        ctx.stroke();
      }
      this.stats.drawCalls++;

      // Outer concentric brass compass rings
      const rings = [innerRingRadius, arenaRadius * 0.56, arenaRadius * 0.82, arenaRadius];
      rings.forEach((radius, idx) => {
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.strokeStyle = idx === rings.length - 1 ? Config.palette.brassSoft : Config.palette.brassFaint;
        ctx.lineWidth = idx === rings.length - 1 ? 1.5 : 1;
        ctx.stroke();
      });
      this.stats.drawCalls++;

      // Subtle tick marks around the outer loom rim
      ctx.strokeStyle = "rgba(232, 197, 118, 0.34)";
      ctx.lineWidth = 1.25;
      const totalTicks = segments * 6;
      for (let i = 0; i < totalTicks; i++) {
        const isMajor = i % 6 === 0;
        const a = (i / totalTicks) * Math.PI * 2;
        const r0 = arenaRadius - (isMajor ? 10 : 5);
        const r1 = arenaRadius + (isMajor ? 6 : 2);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }
      this.stats.drawCalls++;

      ctx.restore();
    }

    _drawAmbientMotes(ctx, engineState) {
      const motes = engineState.world.motes;
      ctx.save();
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const x = Math.cos(m.angle) * m.radius;
        const y = Math.sin(m.angle) * m.radius;
        const twinkle = 0.5 + 0.5 * Math.sin(engineState.time * m.twinkleSpeed + m.phase);
        ctx.globalAlpha = m.alpha * (0.45 + 0.55 * twinkle);
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(x, y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      this.stats.drawCalls++;
    }

    /**
     * Procedural kaleidoscope rosette showcasing the symmetry pipeline.
     */
    _drawKaleidoRosette(ctx, engineState) {
      const { segments, mirror, angle, pulse } = engineState.kaleido;
      const { threads, brass } = Config.palette;
      const arenaRadius = Config.world.arenaRadius;
      const activeBoost = engineState.state === GameState.PLAYING ? 1.0 : 0.78;
      const breathe = 1 + Math.sin(pulse) * 0.04;

      ctx.save();
      ctx.rotate(angle);
      ctx.globalAlpha = activeBoost;

      // Sweeping outer silk ribbons
      this.drawRadialSymmetry(
        segments,
        (c, index) => {
          const colorA = threads[index % threads.length];
          const colorB = threads[(index + 2) % threads.length];
          const outer = arenaRadius * 0.86 * breathe;
          const mid = arenaRadius * 0.52;

          c.beginPath();
          c.moveTo(52, 0);
          c.bezierCurveTo(
            mid * 0.65,
            24 * breathe,
            mid * 1.15,
            58 * breathe,
            outer * 0.86,
            22
          );
          c.strokeStyle = colorA;
          c.lineWidth = 2.6;
          c.lineCap = "round";
          c.globalAlpha = 0.62 * activeBoost;
          c.stroke();

          // Secondary inner jewel arc
          c.beginPath();
          c.moveTo(64, 4);
          c.quadraticCurveTo(mid * 0.82, 42 * breathe, mid * 1.18, 12);
          c.strokeStyle = colorB;
          c.lineWidth = 1.6;
          c.globalAlpha = 0.55 * activeBoost;
          c.stroke();

          // Threaded bead node near outer rim
          const nodeX = outer * 0.72;
          const nodeY = 26 * breathe;
          c.globalAlpha = 0.85 * activeBoost;
          c.fillStyle = colorB;
          c.beginPath();
          c.arc(nodeX, nodeY, 3.6, 0, Math.PI * 2);
          c.fill();

          c.fillStyle = brass;
          c.beginPath();
          c.arc(mid * 0.94, 0, 2.2, 0, Math.PI * 2);
          c.fill();
        },
        mirror
      );

      ctx.restore();
      this.stats.drawCalls += segments * (mirror ? 2 : 1);
    }

    /**
     * Central tactile bobbin spindle representing the player/loom core.
     */
    _drawCenterBobbin(ctx, engineState) {
      const r = Config.world.bobbinRadius;
      const spin = -engineState.kaleido.angle * 1.6;

      ctx.save();
      ctx.rotate(spin);

      // Soft ambient glow halo
      const halo = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.9);
      halo.addColorStop(0, "rgba(232, 197, 118, 0.24)");
      halo.addColorStop(0.55, "rgba(155, 114, 242, 0.08)");
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Outer brass flange
      const flangeGrad = ctx.createLinearGradient(-r, -r, r, r);
      flangeGrad.addColorStop(0, "#f5dc99");
      flangeGrad.addColorStop(0.5, "#d8a855");
      flangeGrad.addColorStop(1, "#9f712f");

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = "#1d1633";
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = flangeGrad;
      ctx.stroke();

      // Wound silk thread segments around the bobbin core
      const threadColors = Config.palette.threads;
      const slice = (Math.PI * 2) / threadColors.length;
      for (let i = 0; i < threadColors.length; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.68, i * slice + 0.08, (i + 1) * slice - 0.08);
        ctx.strokeStyle = threadColors[i];
        ctx.lineWidth = 7.5;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      // Inner brass spindle spokes
      ctx.strokeStyle = "rgba(247, 241, 227, 0.45)";
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
        ctx.lineTo(Math.cos(a) * (r - 5), Math.sin(a) * (r - 5));
        ctx.stroke();
      }

      // Center axle pin
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fillStyle = flangeGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#151126";
      ctx.fill();

      ctx.restore();
      this.stats.drawCalls++;
    }

    /**
     * Subtle cursor preview rendered inside the arena during PLAYING state.
     */
    _drawPointerReticle(ctx, pointer, time) {
      const dist = Math.hypot(pointer.worldX, pointer.worldY);
      const clamped = Math.min(dist, Config.world.arenaRadius);
      const angle = Math.atan2(pointer.worldY, pointer.worldX);
      const px = Math.cos(angle) * clamped;
      const py = Math.sin(angle) * clamped;
      const ringRadius = 11 + Math.sin(time * 5) * 1.5;

      ctx.save();
      ctx.strokeStyle = "rgba(232, 197, 118, 0.25)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = Config.palette.brass;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = Config.palette.ivory;
      ctx.beginPath();
      ctx.arc(px, py, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      this.stats.drawCalls++;
    }

    _drawDebugOverlay(ctx, engineState) {
      const padding = 14;
      const lines = [
        `STATE   : ${engineState.state}`,
        `FPS     : ${engineState.metrics.fps.toFixed(1)}`,
        `DT (ms) : ${(engineState.metrics.frameDt * 1000).toFixed(2)}`,
        `RENDER  : ${this.stats.lastRenderMs.toFixed(2)} ms`,
        `CANVAS  : ${this.canvas.width}x${this.canvas.height} (DPR ${this.dpr})`,
        `VIEW    : ${this.width}x${this.height} (scale ${this.scale.toFixed(2)})`,
        `POINTER : ${engineState.input.pointer.worldX.toFixed(0)}, ${engineState.input.pointer.worldY.toFixed(0)}`,
        `DRAWS   : ${this.stats.drawCalls}`,
        `LAYERS  : ${this.customLayers.length} custom`,
      ];

      ctx.save();
      ctx.font = '12px "Cascadia Code", "Consolas", monospace';
      const lineHeight = 17;
      const boxW = 248;
      const boxH = lines.length * lineHeight + padding * 2 - 4;
      const x = 16;
      const y = this.height - boxH - 16;

      ctx.fillStyle = "rgba(12, 9, 24, 0.82)";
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

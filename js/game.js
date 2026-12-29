/**
 * Kaleido Bobbin — Core Game Engine & State Structure (Phase 2)
 *
 * Provides:
 * - GameState lifecycle (BOOT -> TITLE -> PLAYING <-> PAUSED -> GAME_OVER)
 * - Fixed-timestep accumulator loop with clamped frame delta
 * - Unified keyboard + pointer input state mapped into world coordinates
 * - Rose window puzzle-area instance with Path2D hover & selection inspection
 * - Toggleable symmetry axes (A) and puzzle zone guides (G)
 */
(function (global) {
  "use strict";

  const KB = (global.KaleidoBobbin = global.KaleidoBobbin || {});
  const { Config, GameState } = KB;

  class GameEngine {
    constructor(renderer) {
      this.renderer = renderer;

      this.state = GameState.BOOT;
      this.rafId = null;
      this.running = false;
      this.lastTimestamp = 0;
      this.accumulator = 0;
      this.time = 0;

      this.metrics = {
        fps: 60,
        frameDt: Config.timing.fixedDt,
        fpsTimer: 0,
        fpsFrames: 0,
      };

      this.hud = {
        score: 0,
        level: 1,
      };

      this.kaleido = {
        segments: Config.kaleido.segments,
        mirror: Config.kaleido.mirror,
        angle: 0,
        pulse: 0,
      };

      // Phase 2/3 interactive UI, instructions & puzzle-area state
      this.ui = {
        showAxes: Config.kaleido.showAxesByDefault,
        showPuzzleGuides: Config.kaleido.showPuzzleGuidesByDefault,
        showInstructions: false,
        activeZoneId: null,
        hoveredPaneId: null,
        selectedPaneId: null,
      };

      this.input = {
        keys: new Set(),
        pointer: {
          clientX: 0,
          clientY: 0,
          worldX: 0,
          worldY: 0,
          down: false,
          inside: false,
        },
      };

      this.world = {
        roseWindow: KB.RoseWindow ? new KB.RoseWindow(Config.kaleido.segments) : null,
        bobbinSystem: KB.BobbinSystem ? new KB.BobbinSystem() : null,
        motes: this._createAmbientMotes(Config.kaleido.ambientMoteCount),
        entities: [],
        threads: [],
        particles: [],
      };

      this.listeners = {
        stateChange: [],
        hudChange: [],
        uiChange: [],
        update: [],
      };

      this._boundTick = this._tick.bind(this);
      this._boundResize = this._handleResize.bind(this);
      this._boundKeyDown = this._handleKeyDown.bind(this);
      this._boundKeyUp = this._handleKeyUp.bind(this);
      this._boundPointerMove = this._handlePointerMove.bind(this);
      this._boundPointerDown = this._handlePointerDown.bind(this);
      this._boundPointerUp = this._handlePointerUp.bind(this);
      this._boundPointerLeave = this._handlePointerLeave.bind(this);
      this._boundWheel = this._handleWheel.bind(this);
      this._boundContextMenu = this._handleContextMenu.bind(this);
    }

    init() {
      this._attachEvents();
      this.setState(GameState.TITLE);
      this._emitHud();
      this._emitUi();
      this.startLoop();
      return this;
    }

    destroy() {
      this.stopLoop();
      this._detachEvents();
    }

    on(eventName, callback) {
      if (this.listeners[eventName]) {
        this.listeners[eventName].push(callback);
      }
      return () => {
        const list = this.listeners[eventName];
        if (!list) return;
        const idx = list.indexOf(callback);
        if (idx >= 0) list.splice(idx, 1);
      };
    }

    setState(nextState) {
      if (this.state === nextState) return;
      const prevState = this.state;
      this.state = nextState;
      if (nextState !== GameState.PLAYING) {
        this.ui.hoveredPaneId = null;
      }
      this.listeners.stateChange.forEach((cb) => cb(nextState, prevState));
      this._emitUi();
    }

    startGame() {
      this.reset();
      this.setState(GameState.PLAYING);
    }

    togglePause() {
      if (this.state === GameState.PLAYING) {
        this.setState(GameState.PAUSED);
      } else if (this.state === GameState.PAUSED) {
        this.setState(GameState.PLAYING);
      }
    }

    returnToTitle() {
      this.reset();
      this.setState(GameState.TITLE);
    }

    reset() {
      this.hud.score = 0;
      this.hud.level = 1;
      this.kaleido.angle = 0;
      this.kaleido.pulse = 0;
      this.ui.showInstructions = false;
      this.ui.activeZoneId = null;
      this.ui.hoveredPaneId = null;
      this.ui.selectedPaneId = null;
      this.world.entities.length = 0;
      this.world.threads.length = 0;
      this.world.particles.length = 0;
      if (this.world.roseWindow && this.world.roseWindow.resetTargets) {
        this.world.roseWindow.resetTargets();
      }
      if (this.world.bobbinSystem) {
        this.world.bobbinSystem.reset();
      }
      this._emitHud();
      this._emitUi();
    }

    selectBobbinShape(shapeId) {
      if (!this.world.bobbinSystem) return;
      this.world.bobbinSystem.selectShape(shapeId);
      this._updateHoverPane();
      this._emitUi();
    }

    rotateActiveBobbin(steps = 1) {
      if (!this.world.bobbinSystem) return;
      this.world.bobbinSystem.rotateActive(steps);
      this._updateHoverPane();
      this._emitUi();
    }

    cycleBobbinColor(delta = 1) {
      if (!this.world.bobbinSystem) return;
      this.world.bobbinSystem.cycleColor(delta);
      this._emitUi();
    }

    toggleBobbinMirror() {
      if (!this.world.bobbinSystem) return false;
      const enabled = this.world.bobbinSystem.toggleMirror();
      this._updateHoverPane();
      this._emitUi();
      return enabled;
    }

    toggleConnectionPoints() {
      if (!this.world.bobbinSystem) return false;
      const shown = this.world.bobbinSystem.toggleConnectionPoints();
      this._emitUi();
      return shown;
    }

    openInstructions() {
      this.ui.showInstructions = true;
      this._emitUi();
    }

    closeInstructions() {
      if (!this.ui.showInstructions) return;
      this.ui.showInstructions = false;
      this._emitUi();
    }

    toggleInstructions() {
      this.ui.showInstructions = !this.ui.showInstructions;
      this._emitUi();
      return this.ui.showInstructions;
    }

    setActiveZone(zoneId) {
      this.ui.activeZoneId = zoneId || null;
      this._emitUi();
    }

    toggleZone(zoneId) {
      this.ui.activeZoneId = this.ui.activeZoneId === zoneId ? null : zoneId;
      this._emitUi();
    }

    toggleDebug() {
      this.renderer.showDebug = !this.renderer.showDebug;
      this._emitUi();
      return this.renderer.showDebug;
    }

    toggleAxes() {
      this.ui.showAxes = !this.ui.showAxes;
      this._emitUi();
      return this.ui.showAxes;
    }

    togglePuzzleGuides() {
      this.ui.showPuzzleGuides = !this.ui.showPuzzleGuides;
      this._emitUi();
      return this.ui.showPuzzleGuides;
    }

    startLoop() {
      if (this.running) return;
      this.running = true;
      this.lastTimestamp = performance.now();
      this.accumulator = 0;
      this.rafId = requestAnimationFrame(this._boundTick);
    }

    stopLoop() {
      this.running = false;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    _tick(timestamp) {
      if (!this.running) return;

      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const frameDt = Math.max(0, Math.min(rawDt, Config.timing.maxFrameDt));
      this.metrics.frameDt = frameDt;

      this.metrics.fpsTimer += rawDt;
      this.metrics.fpsFrames += 1;
      if (this.metrics.fpsTimer >= 0.25) {
        this.metrics.fps = this.metrics.fpsFrames / this.metrics.fpsTimer;
        this.metrics.fpsTimer = 0;
        this.metrics.fpsFrames = 0;
      }

      const { fixedDt, maxStepsPerFrame } = Config.timing;
      this.accumulator += frameDt;
      let steps = 0;
      while (this.accumulator >= fixedDt && steps < maxStepsPerFrame) {
        this._update(fixedDt);
        this.accumulator -= fixedDt;
        steps++;
      }

      this.renderer.render(this);
      this.rafId = requestAnimationFrame(this._boundTick);
    }

    _update(dt) {
      if (this.state === GameState.PAUSED) {
        return;
      }

      this.time += dt;

      const speed =
        this.state === GameState.PLAYING
          ? Config.kaleido.playingRotationSpeed
          : Config.kaleido.baseRotationSpeed;

      this.kaleido.angle = (this.kaleido.angle + speed * dt) % (Math.PI * 2);
      this.kaleido.pulse += dt * (this.state === GameState.PLAYING ? 2.2 : 1.4);

      const motes = this.world.motes;
      for (let i = 0; i < motes.length; i++) {
        motes[i].angle += motes[i].orbitSpeed * dt;
      }

      if (this.world.bobbinSystem) {
        this.world.bobbinSystem.update(dt);
        if (this.state === GameState.PLAYING && this.input.pointer.inside) {
          const hovered = this.world.roseWindow && this.ui.hoveredPaneId
            ? this.world.roseWindow.getPaneById(this.ui.hoveredPaneId)
            : null;
          this.world.bobbinSystem.updateAlignment(
            this.input.pointer.worldX,
            this.input.pointer.worldY,
            this.world.roseWindow,
            hovered
          );
        }
      }

      this.listeners.update.forEach((cb) => cb(dt, this));
    }

    _createAmbientMotes(count) {
      const palette = Config.palette.threads;
      const maxR = Config.roseWindow.frameOuter * 1.18;
      const minR = Config.roseWindow.frameInner * 0.96;
      const motes = [];

      for (let i = 0; i < count; i++) {
        const seed = (i + 1) * 1.6180339;
        const frac = seed - Math.floor(seed);
        motes.push({
          angle: (i / count) * Math.PI * 2 + frac * 0.4,
          radius: minR + frac * (maxR - minR),
          size: 1.3 + (i % 3) * 0.85,
          orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.03 + frac * 0.06),
          twinkleSpeed: 1.1 + frac * 2.0,
          phase: i * 0.9,
          alpha: 0.22 + frac * 0.42,
          color: i % 3 === 0 ? Config.palette.brass : palette[i % palette.length],
        });
      }

      return motes;
    }

    _emitHud() {
      this.listeners.hudChange.forEach((cb) => cb({ ...this.hud }));
    }

    _emitUi() {
      const rw = this.world.roseWindow;
      const bs = this.world.bobbinSystem;
      const activeId = this.ui.hoveredPaneId || this.ui.selectedPaneId;
      const activePane = rw && activeId ? rw.getPaneById(activeId) : null;
      this.listeners.uiChange.forEach((cb) =>
        cb({
          ...this.ui,
          showDebug: this.renderer.showDebug,
          activePane,
          summary: rw ? rw.getSummary() : null,
          zoneStats: rw ? rw.getZoneStats() : [],
          bobbinSummary: bs ? bs.getSummary() : null,
          showConnectionPoints: bs ? bs.showConnectionPoints : false,
          activeBobbinColorId: bs ? bs.getActiveTemplate().colorId : null,
        })
      );
    }

    _updateHoverPane() {
      if (this.state !== GameState.PLAYING || !this.world.roseWindow) {
        if (this.ui.hoveredPaneId !== null) {
          this.ui.hoveredPaneId = null;
          this._emitUi();
        }
        return;
      }

      const hit = this.world.roseWindow.hitTest(
        this.renderer.ctx,
        this.input.pointer.worldX,
        this.input.pointer.worldY
      );
      const nextId = hit ? hit.id : null;
      if (this.world.bobbinSystem) {
        this.world.bobbinSystem.updateAlignment(
          this.input.pointer.worldX,
          this.input.pointer.worldY,
          this.world.roseWindow,
          hit
        );
      }
      if (nextId !== this.ui.hoveredPaneId) {
        this.ui.hoveredPaneId = nextId;
        this._emitUi();
      }
    }

    _attachEvents() {
      const canvas = this.renderer.canvas;
      window.addEventListener("resize", this._boundResize);
      window.addEventListener("keydown", this._boundKeyDown);
      window.addEventListener("keyup", this._boundKeyUp);
      canvas.addEventListener("pointermove", this._boundPointerMove);
      canvas.addEventListener("pointerdown", this._boundPointerDown);
      window.addEventListener("pointerup", this._boundPointerUp);
      canvas.addEventListener("pointerleave", this._boundPointerLeave);
      canvas.addEventListener("wheel", this._boundWheel, { passive: false });
      canvas.addEventListener("contextmenu", this._boundContextMenu);
    }

    _detachEvents() {
      const canvas = this.renderer.canvas;
      window.removeEventListener("resize", this._boundResize);
      window.removeEventListener("keydown", this._boundKeyDown);
      window.removeEventListener("keyup", this._boundKeyUp);
      canvas.removeEventListener("pointermove", this._boundPointerMove);
      canvas.removeEventListener("pointerdown", this._boundPointerDown);
      window.removeEventListener("pointerup", this._boundPointerUp);
      canvas.removeEventListener("pointerleave", this._boundPointerLeave);
      canvas.removeEventListener("wheel", this._boundWheel);
      canvas.removeEventListener("contextmenu", this._boundContextMenu);
    }

    _handleResize() {
      this.renderer.resize();
    }

    _handleKeyDown(event) {
      const key = event.key.toLowerCase();
      this.input.keys.add(key);

      if (event.repeat) return;

      if (key === "escape" && this.ui.showInstructions) {
        this.closeInstructions();
        return;
      }

      if (key === "h") {
        this.toggleInstructions();
        return;
      }

      if (this.ui.showInstructions) {
        if (key === "enter" && this.state === GameState.TITLE) {
          this.startGame();
        }
        return;
      }

      if (key === "p") {
        this.togglePause();
      } else if (key === "d") {
        this.toggleDebug();
      } else if (key === "a") {
        this.toggleAxes();
      } else if (key === "g") {
        this.togglePuzzleGuides();
      } else if (key === "c") {
        this.toggleConnectionPoints();
      } else if (key === "m") {
        this.toggleBobbinMirror();
      } else if (key === "q" && this.state === GameState.PLAYING) {
        this.rotateActiveBobbin(-1);
      } else if (key === "e" && this.state === GameState.PLAYING) {
        this.rotateActiveBobbin(1);
      } else if (key === "r" && (this.state === GameState.PLAYING || this.state === GameState.PAUSED)) {
        this.reset();
        this.setState(GameState.PLAYING);
      } else if (key === "enter" && this.state === GameState.TITLE) {
        this.startGame();
      }
    }

    _handleKeyUp(event) {
      this.input.keys.delete(event.key.toLowerCase());
    }

    _handlePointerMove(event) {
      const worldPos = this.renderer.screenToWorld(event.clientX, event.clientY);
      this.input.pointer.clientX = event.clientX;
      this.input.pointer.clientY = event.clientY;
      this.input.pointer.worldX = worldPos.x;
      this.input.pointer.worldY = worldPos.y;
      this.input.pointer.inside = true;
      this._updateHoverPane();
    }

    _handlePointerDown(event) {
      this._handlePointerMove(event);
      this.input.pointer.down = true;
      if (this.state === GameState.PLAYING && this.world.roseWindow) {
        const hit = this.world.roseWindow.hitTest(
          this.renderer.ctx,
          this.input.pointer.worldX,
          this.input.pointer.worldY
        );
        this.ui.selectedPaneId = hit ? hit.id : null;
        if (hit && this.world.bobbinSystem) {
          if (event.button === 2) {
            this.world.bobbinSystem.removeByPane(hit.id, this.world.roseWindow);
          } else {
            this.world.bobbinSystem.placeOnPane(hit, this.world.roseWindow);
          }
        }
        this._emitUi();
      }
    }

    _handleWheel(event) {
      if (this.state !== GameState.PLAYING || !this.world.bobbinSystem) return;
      event.preventDefault();
      this.rotateActiveBobbin(event.deltaY > 0 ? 1 : -1);
    }

    _handleContextMenu(event) {
      if (this.state === GameState.PLAYING) {
        event.preventDefault();
      }
    }

    _handlePointerUp() {
      this.input.pointer.down = false;
    }

    _handlePointerLeave() {
      this.input.pointer.inside = false;
      this.input.pointer.down = false;
      if (this.ui.hoveredPaneId !== null) {
        this.ui.hoveredPaneId = null;
        this._emitUi();
      }
    }
  }

  KB.GameEngine = GameEngine;
})(window);

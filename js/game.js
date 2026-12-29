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

      // Phase 2/3/6 interactive UI, instructions, puzzle-area & validation state
      this.ui = {
        showAxes: Config.kaleido.showAxesByDefault,
        showPuzzleGuides: Config.kaleido.showPuzzleGuidesByDefault,
        showInstructions: false,
        activeZoneId: null,
        hoveredPaneId: null,
        selectedPaneId: null,
        validationPulse: 0,
        outcome: null, // "victory" | "failure" | null
        failureMessage: "",
      };
      this.sessionElapsed = 0;
      this._windValidateTimer = 0;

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
        validator: KB.SymmetryValidator ? new KB.SymmetryValidator() : null,
        wind: KB.WindSystem ? new KB.WindSystem() : null,
        energy: KB.SpoolEnergySystem ? new KB.SpoolEnergySystem() : null,
        levels: KB.LevelManager ? new KB.LevelManager() : null,
        audio: KB.SoundEngine ? new KB.SoundEngine() : null,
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
      this._boundDoubleClick = this._handleDoubleClick.bind(this);
      this._boundBlur = this._handleBlur.bind(this);
      this._lastCanvasCursor = "crosshair";
      this._didDragMove = false;
      this._pointerDownPos = { x: 0, y: 0 };
    }

    init() {
      this._attachEvents();
      this._runValidation(false);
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
      if (this.world.levels) {
        this.world.levels.resetToFirst();
      }
      this.reset();
      this.setState(GameState.PLAYING);
    }

    restartLevel() {
      this.reset();
      this.setState(GameState.PLAYING);
    }

    nextLevel() {
      if (this.world.levels && this.world.levels.advanceLevel()) {
        this.reset();
        this.setState(GameState.PLAYING);
      } else {
        this.startGame();
      }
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
      const lvl = this.world.levels ? this.world.levels.getCurrentLevel() : null;
      this.hud.score = 0;
      this.hud.level = lvl ? lvl.number : 1;
      this.kaleido.angle = 0;
      this.kaleido.pulse = 0;
      this.ui.showInstructions = false;
      this.ui.activeZoneId = null;
      this.ui.hoveredPaneId = null;
      this.ui.selectedPaneId = null;
      this.ui.validationPulse = 0;
      this.ui.outcome = null;
      this.ui.failureMessage = "";
      this.sessionElapsed = 0;
      this.world.entities.length = 0;
      this.world.threads.length = 0;
      this.world.particles.length = 0;
      if (this.world.roseWindow && this.world.roseWindow.resetTargets) {
        const targetSegments = lvl && lvl.segments ? lvl.segments : Config.kaleido.segments;
        if (this.world.roseWindow.segments !== targetSegments) {
          this.world.roseWindow.build(targetSegments);
        }
        this.world.roseWindow.resetTargets();
        if (this.world.levels) {
          this.world.levels.applyToRoseWindow(this.world.roseWindow);
        }
      }
      if (this.world.bobbinSystem) {
        this.world.bobbinSystem.reset();
        if (this.world.levels && this.world.roseWindow) {
          this.world.levels.seedMisalignedBobbins(this.world.roseWindow, this.world.bobbinSystem);
        }
      }
      if (this.world.wind) {
        this.world.wind.reset();
        if (lvl) {
          this.world.wind.enabled = lvl.windEnabled;
          this.world.wind.baseStrength = lvl.windStrength;
          this.world.wind.swirlStrength = lvl.swirlStrength || 0;
          this.world.wind.windVariability = lvl.windVariability || 0;
        }
      }
      if (this.world.energy) {
        this.world.energy.reset();
      }
      this._runValidation(false);
      this._emitHud();
      this._emitUi();
    }

    triggerValidationPulse() {
      this.ui.validationPulse = 1.0;
      this._runValidation(true);
      this._emitUi();
    }

    _runValidation(allowComplete = true) {
      if (!this.world.validator) return null;
      const activeRings = this.world.levels
        ? this.world.levels.getCurrentLevel().activeRings
        : null;
      const report = this.world.validator.validate(
        this.world.roseWindow,
        this.world.bobbinSystem,
        activeRings
      );
      if (this.hud.score !== report.score) {
        this.hud.score = report.score;
        this._emitHud();
      }
      if (allowComplete && report.complete && this.state === GameState.PLAYING) {
        this.ui.validationPulse = 1.0;
        this.ui.outcome = "victory";
        this.ui.failureMessage = "";
        if (this.world.audio) this.world.audio.playVictory();
        this.setState(GameState.GAME_OVER);
      } else if (
        allowComplete &&
        this.world.energy &&
        this.world.energy.exhausted &&
        !report.complete &&
        this.state === GameState.PLAYING
      ) {
        this.ui.outcome = "failure";
        this.ui.failureMessage = "Spool energy exhausted before symmetry was restored.";
        if (this.world.audio) this.world.audio.playFailure();
        this.setState(GameState.GAME_OVER);
      }
      return report;
    }

    selectBobbinShape(shapeId) {
      if (!this.world.bobbinSystem) return;
      this.world.bobbinSystem.selectShape(shapeId);
      this._updateHoverPane();
      this._emitUi();
    }

    rotateActiveBobbin(steps = 1, fine = false) {
      if (!this.world.bobbinSystem) return;
      if (this.world.energy && !this.world.energy.consume(Config.spoolEnergy.rotateCost, "rotate")) {
        if (this.world.audio) this.world.audio.playError();
        this._emitUi();
        return;
      }
      if (this.world.audio) this.world.audio.playRotate();
      this.world.bobbinSystem.rotateActive(steps, fine);
      this._runValidation(true);
      this._updateHoverPane();
      this._emitUi();
    }

    placeActiveAtCursor() {
      const bs = this.world.bobbinSystem;
      const rw = this.world.roseWindow;
      if (!bs || !rw) return;

      if (this.world.energy && !this.world.energy.consume(Config.spoolEnergy.placeCost, "place")) {
        this._emitUi();
        return;
      }

      // If a placed bobbin is selected, snap it cleanly to the nearest pane (or deselect)
      if (bs.selectedBobbinId) {
        bs.beginDrag(bs.selectedBobbinId, bs.cursorPos.x, bs.cursorPos.y);
        bs.endDrag(rw);
        bs.selectBobbin(null);
        this._runValidation(true);
        this._emitUi();
        return;
      }

      const hovered = rw.hitTest(this.renderer.ctx, bs.cursorPos.x, bs.cursorPos.y);
      if (hovered) {
        bs.placeOnPane(hovered, rw);
      } else {
        bs.placeAtPosition(bs.cursorPos.x, bs.cursorPos.y, rw);
      }
      this._runValidation(true);
      this._emitUi();
    }

    removeSelectedBobbin() {
      const bs = this.world.bobbinSystem;
      if (!bs || !bs.selectedBobbinId) return;
      bs.removeBobbin(bs.selectedBobbinId, this.world.roseWindow);
      this._runValidation(false);
      this._emitUi();
    }

    cyclePlacedSelection(delta = 1) {
      const bs = this.world.bobbinSystem;
      if (!bs) return;
      bs.cycleSelection(delta);
      this._emitUi();
    }

    cycleBobbinColor(delta = 1) {
      if (!this.world.bobbinSystem) return;
      if (this.world.energy && !this.world.energy.consume(Config.spoolEnergy.colorCost, "recolor")) {
        this._emitUi();
        return;
      }
      this.world.bobbinSystem.cycleColor(delta);
      this._runValidation(true);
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

    toggleWind() {
      if (!this.world.wind) return false;
      const enabled = this.world.wind.toggle();
      this._emitUi();
      return enabled;
    }

    rotateWindDirection(deltaRad) {
      if (!this.world.wind) return;
      this.world.wind.rotateDirection(deltaRad);
      this._emitUi();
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

      if (this.state === GameState.PLAYING && !this.ui.showInstructions) {
        this.sessionElapsed += dt;
      }

      if (this.ui.validationPulse > 0) {
        this.ui.validationPulse = Math.max(0, this.ui.validationPulse - dt * 1.15);
      }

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
        const bs = this.world.bobbinSystem;

        // Smooth keyboard bobbin movement (WASD + Arrow keys; Shift for precision)
        if (this.state === GameState.PLAYING && !this.ui.showInstructions) {
          let moveX = 0;
          let moveY = 0;
          if (this.input.keys.has("arrowleft") || this.input.keys.has("a")) moveX -= 1;
          if (this.input.keys.has("arrowright") || this.input.keys.has("d")) moveX += 1;
          if (this.input.keys.has("arrowup") || this.input.keys.has("w")) moveY -= 1;
          if (this.input.keys.has("arrowdown") || this.input.keys.has("s")) moveY += 1;

          if (moveX !== 0 || moveY !== 0) {
            const canMove =
              !this.world.energy ||
              this.world.energy.consumeContinuous(Config.spoolEnergy.moveCostPerSec, dt, "move");
            if (canMove) {
              const len = Math.hypot(moveX, moveY);
              const speed =
                Config.bobbinSystem.moveSpeed *
                (this.input.keys.has("shift") ? Config.bobbinSystem.fineMoveMultiplier : 1);
              bs.moveBy((moveX / len) * speed * dt, (moveY / len) * speed * dt, this.world.roseWindow);

              const hitPane = this.world.roseWindow
                ? this.world.roseWindow.hitTest(this.renderer.ctx, bs.cursorPos.x, bs.cursorPos.y)
                : null;
              this.ui.hoveredPaneId = hitPane ? hitPane.id : null;
              bs.updateAlignment(bs.cursorPos.x, bs.cursorPos.y, this.world.roseWindow, hitPane);
              if (bs.selectedBobbinId) {
                this._runValidation(false);
              }
            }
            this._emitUi();
          }
        }

        if (this.world.energy) {
          this.world.energy.update(dt);
        }

        bs.update(dt);

        if (this.world.wind && this.state === GameState.PLAYING && !this.ui.showInstructions) {
          this.world.wind.update(dt, bs);
          if (this.world.wind.enabled && bs.placedBobbins.length > 0) {
            this._windValidateTimer += dt;
            if (this._windValidateTimer >= 0.25) {
              this._windValidateTimer = 0;
              this._runValidation(false);
            }
          }
        }

        if (this.state === GameState.PLAYING) {
          bs.resolveCollisions();
        }

        if (this.state === GameState.PLAYING && (this.input.pointer.inside || bs.controlMode === "keyboard")) {
          const px = bs.controlMode === "keyboard" ? bs.cursorPos.x : this.input.pointer.worldX;
          const py = bs.controlMode === "keyboard" ? bs.cursorPos.y : this.input.pointer.worldY;
          const hovered = this.world.roseWindow && this.ui.hoveredPaneId
            ? this.world.roseWindow.getPaneById(this.ui.hoveredPaneId)
            : null;
          bs.updateAlignment(px, py, this.world.roseWindow, hovered);
        }

        this._syncCanvasCursor();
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
      const v = this.world.validator ? this.world.validator.lastReport : null;
      const activeId = this.ui.hoveredPaneId || this.ui.selectedPaneId;
      const activePane = rw && activeId ? rw.getPaneById(activeId) : null;
      const selectedBobbin = bs ? bs.getSelectedBobbin() : null;
      const selectedStatus =
        selectedBobbin && this.world.validator
          ? this.world.validator.getBobbinStatus(selectedBobbin.id)
          : null;
      const activeSlotStatus =
        activePane && this.world.validator
          ? this.world.validator.getSlotStatus(activePane.id)
          : null;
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
          validation: v,
          selectedStatus,
          activeSlotStatus,
          sessionElapsed: this.sessionElapsed,
          windSummary: this.world.wind ? this.world.wind.getSummary() : null,
          energySummary: this.world.energy ? this.world.energy.getSummary() : null,
          levelInfo: this.world.levels ? this.world.levels.getCurrentLevel() : null,
          hasNextLevel: this.world.levels ? this.world.levels.hasNextLevel() : false,
        })
      );
    }

    _syncCanvasCursor() {
      const bs = this.world.bobbinSystem;
      let cursor = "crosshair";
      if (this.state !== GameState.PLAYING || this.ui.showInstructions) {
        cursor = "default";
      } else if (bs && bs.draggingBobbinId) {
        cursor = "grabbing";
      } else if (bs && bs.hoveredBobbinId) {
        cursor = "grab";
      }
      if (cursor !== this._lastCanvasCursor) {
        this._lastCanvasCursor = cursor;
        this.renderer.canvas.style.cursor = cursor;
      }
    }

    _updateHoverPane() {
      if (this.state !== GameState.PLAYING || !this.world.roseWindow) {
        if (this.ui.hoveredPaneId !== null) {
          this.ui.hoveredPaneId = null;
          this._emitUi();
        }
        return;
      }

      const bs = this.world.bobbinSystem;
      const wx = bs && bs.controlMode === "keyboard" ? bs.cursorPos.x : this.input.pointer.worldX;
      const wy = bs && bs.controlMode === "keyboard" ? bs.cursorPos.y : this.input.pointer.worldY;

      const hit = this.world.roseWindow.hitTest(this.renderer.ctx, wx, wy);
      const nextId = hit ? hit.id : null;
      const prevBobbinHover = bs ? bs.hoveredBobbinId : null;

      if (bs) {
        const hitBobbin = this.input.pointer.inside
          ? bs.findBobbinAt(this.input.pointer.worldX, this.input.pointer.worldY)
          : null;
        bs.hoveredBobbinId = hitBobbin ? hitBobbin.id : null;
        bs.updateAlignment(wx, wy, this.world.roseWindow, hit);
      }

      if (nextId !== this.ui.hoveredPaneId || (bs && prevBobbinHover !== bs.hoveredBobbinId)) {
        this.ui.hoveredPaneId = nextId;
        this._emitUi();
      }
    }

    _attachEvents() {
      const canvas = this.renderer.canvas;
      window.addEventListener("resize", this._boundResize);
      window.addEventListener("keydown", this._boundKeyDown);
      window.addEventListener("keyup", this._boundKeyUp);
      window.addEventListener("blur", this._boundBlur);
      canvas.addEventListener("pointermove", this._boundPointerMove);
      canvas.addEventListener("pointerdown", this._boundPointerDown);
      window.addEventListener("pointerup", this._boundPointerUp);
      canvas.addEventListener("pointerleave", this._boundPointerLeave);
      canvas.addEventListener("wheel", this._boundWheel, { passive: false });
      canvas.addEventListener("contextmenu", this._boundContextMenu);
      canvas.addEventListener("dblclick", this._boundDoubleClick);
    }

    _detachEvents() {
      const canvas = this.renderer.canvas;
      window.removeEventListener("resize", this._boundResize);
      window.removeEventListener("keydown", this._boundKeyDown);
      window.removeEventListener("keyup", this._boundKeyUp);
      window.removeEventListener("blur", this._boundBlur);
      canvas.removeEventListener("pointermove", this._boundPointerMove);
      canvas.removeEventListener("pointerdown", this._boundPointerDown);
      window.removeEventListener("pointerup", this._boundPointerUp);
      canvas.removeEventListener("pointerleave", this._boundPointerLeave);
      canvas.removeEventListener("wheel", this._boundWheel);
      canvas.removeEventListener("contextmenu", this._boundContextMenu);
      canvas.removeEventListener("dblclick", this._boundDoubleClick);
    }

    _handleBlur() {
      this.input.keys.clear();
      this.input.pointer.down = false;
      if (this.world.bobbinSystem && this.world.bobbinSystem.draggingBobbinId) {
        this.world.bobbinSystem.endDrag(this.world.roseWindow);
      }
    }

    _handleResize() {
      this.renderer.resize();
    }

    _handleKeyDown(event) {
      const key = event.key.toLowerCase();
      this.input.keys.add(key);

      // Prevent browser scrolling on Arrow / Space / Tab while playing
      if (
        this.state === GameState.PLAYING &&
        !this.ui.showInstructions &&
        ["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "tab"].includes(key)
      ) {
        event.preventDefault();
      }

      if (event.repeat) return;

      if (key === "escape") {
        if (this.ui.showInstructions) {
          this.closeInstructions();
        } else if (this.world.bobbinSystem && this.world.bobbinSystem.selectedBobbinId) {
          this.world.bobbinSystem.selectBobbin(null);
          this._emitUi();
        }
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
      } else if (key === "`" || key === "f3") {
        event.preventDefault();
        this.toggleDebug();
      } else if (key === "x") {
        this.toggleAxes();
      } else if (key === "g") {
        this.togglePuzzleGuides();
      } else if (key === "c") {
        this.toggleConnectionPoints();
      } else if (key === "m") {
        this.toggleBobbinMirror();
      } else if (key === "v" && this.state === GameState.PLAYING) {
        this.triggerValidationPulse();
      } else if (key === "f") {
        this.toggleWind();
      } else if (key === "," && this.state === GameState.PLAYING) {
        this.rotateWindDirection(-Math.PI / 12);
      } else if (key === "." && this.state === GameState.PLAYING) {
        this.rotateWindDirection(Math.PI / 12);
      } else if (key === "q" && this.state === GameState.PLAYING) {
        this.rotateActiveBobbin(-1, event.shiftKey);
      } else if (key === "e" && this.state === GameState.PLAYING) {
        this.rotateActiveBobbin(1, event.shiftKey);
      } else if (key === "[" && this.state === GameState.PLAYING) {
        this.cycleBobbinColor(-1);
      } else if (key === "]" && this.state === GameState.PLAYING) {
        this.cycleBobbinColor(1);
      } else if (key === " " && this.state === GameState.PLAYING) {
        this.placeActiveAtCursor();
      } else if (key === "tab" && this.state === GameState.PLAYING) {
        this.cyclePlacedSelection(event.shiftKey ? -1 : 1);
      } else if (
        (key === "delete" || key === "backspace") &&
        this.state === GameState.PLAYING
      ) {
        this.removeSelectedBobbin();
      } else if (
        this.state === GameState.PLAYING &&
        ["1", "2", "3", "4", "5", "6"].includes(key) &&
        KB.ShapeOrder
      ) {
        const shapeId = KB.ShapeOrder[Number(key) - 1];
        if (shapeId) this.selectBobbinShape(shapeId);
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

      const bs = this.world.bobbinSystem;
      if (bs) {
        bs.controlMode = "mouse";
        if (bs.draggingBobbinId) {
          const moved = Math.hypot(
            event.clientX - this._pointerDownPos.x,
            event.clientY - this._pointerDownPos.y
          );
          if (moved > 4) this._didDragMove = true;
          bs.updateDrag(worldPos.x, worldPos.y, this.world.roseWindow);
        } else {
          bs.cursorPos.x = worldPos.x;
          bs.cursorPos.y = worldPos.y;
        }
      }

      this._updateHoverPane();
    }

    _handlePointerDown(event) {
      this._handlePointerMove(event);
      this.input.pointer.down = true;
      this._didDragMove = false;
      this._pointerDownPos = { x: event.clientX, y: event.clientY };

      if (this.state !== GameState.PLAYING || !this.world.roseWindow) return;

      const bs = this.world.bobbinSystem;
      const wx = this.input.pointer.worldX;
      const wy = this.input.pointer.worldY;
      const hitBobbin = bs ? bs.findBobbinAt(wx, wy) : null;
      const hitPane = this.world.roseWindow.hitTest(this.renderer.ctx, wx, wy);

      // Right-click removes bobbin (or clears pane)
      if (event.button === 2) {
        if (hitBobbin && bs) {
          bs.removeBobbin(hitBobbin.id, this.world.roseWindow);
        } else if (hitPane && bs) {
          bs.removeByPane(hitPane.id, this.world.roseWindow);
        }
        this._runValidation(false);
        this._emitUi();
        return;
      }

      // Left-click on a placed bobbin selects & starts dragging it
      if (hitBobbin && bs) {
        if (this.world.energy && this.world.energy.exhausted) {
          this.world.energy.consume(1, "drag");
          this._emitUi();
          return;
        }
        bs.beginDrag(hitBobbin.id, wx, wy);
        this.ui.selectedPaneId = hitBobbin.placedPaneId || (hitPane ? hitPane.id : null);
        this._emitUi();
        return;
      }

      // Left-click on empty pane places active shared bobbin (and mirrored twin)
      this.ui.selectedPaneId = hitPane ? hitPane.id : null;
      if (hitPane && bs) {
        if (this.world.energy && !this.world.energy.consume(Config.spoolEnergy.placeCost, "place")) {
          if (this.world.audio) this.world.audio.playError();
          this._emitUi();
          return;
        }
        // Easy-play assist: auto-match the slot's shape & color if clicking a target slot
        if (hitPane.role === "target") {
          const targetShape = hitPane.shape === "circle" ? "medallion" : hitPane.shape;
          bs.selectShape(targetShape);
          const tpl = bs.getActiveTemplate();
          tpl.colorId = hitPane.targetColorId;
          tpl.setTargetRotation(0);
          tpl.rotation = 0;
        }
        if (this.world.audio) this.world.audio.playPlace();
        bs.selectBobbin(null);
        bs.placeOnPane(hitPane, this.world.roseWindow);
        this._runValidation(true);
      } else if (bs) {
        bs.selectBobbin(null);
      }
      this._emitUi();
    }

    _handlePointerUp() {
      this.input.pointer.down = false;
      const bs = this.world.bobbinSystem;
      if (bs && bs.draggingBobbinId) {
        bs.endDrag(this.world.roseWindow);
        this._runValidation(true);
        this._emitUi();
      }
    }

    _handleDoubleClick(event) {
      if (this.state !== GameState.PLAYING || !this.world.bobbinSystem) return;
      const worldPos = this.renderer.screenToWorld(event.clientX, event.clientY);
      const hitBobbin = this.world.bobbinSystem.findBobbinAt(worldPos.x, worldPos.y);
      if (hitBobbin) {
        this.world.bobbinSystem.selectBobbin(hitBobbin.id);
        this.rotateActiveBobbin(1, event.shiftKey);
      }
    }

    _handleWheel(event) {
      if (this.state !== GameState.PLAYING || !this.world.bobbinSystem) return;
      event.preventDefault();
      this.rotateActiveBobbin(event.deltaY > 0 ? 1 : -1, event.shiftKey);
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

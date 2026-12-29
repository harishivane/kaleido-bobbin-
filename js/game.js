/**
 * Kaleido Bobbin — Core Game Engine & State Structure (Phase 1)
 *
 * Provides:
 * - GameState lifecycle (BOOT -> TITLE -> PLAYING <-> PAUSED -> GAME_OVER)
 * - Fixed-timestep accumulator loop with clamped frame delta
 * - Unified keyboard + pointer input state mapped into world coordinates
 * - Entity / ambient world containers ready for Phase 2 gameplay systems
 * - Event hooks (onStateChange, onHudChange, onUpdate)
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

      // Simulation metrics for debug overlay & profiling
      this.metrics = {
        fps: 60,
        frameDt: Config.timing.fixedDt,
        fpsTimer: 0,
        fpsFrames: 0,
      };

      // HUD data snapshot (mutated by gameplay in later phases)
      this.hud = {
        score: 0,
        level: 1,
      };

      // Kaleidoscope visual/simulation core parameters
      this.kaleido = {
        segments: Config.kaleido.segments,
        mirror: Config.kaleido.mirror,
        angle: 0,
        pulse: 0,
      };

      // Input state (normalized for Phase 2 mechanics)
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

      // Structured world container ready for entities, threads, pickups & particles
      this.world = {
        motes: this._createAmbientMotes(Config.kaleido.ambientMoteCount),
        entities: [],
        threads: [],
        particles: [],
      };

      // Subscribers
      this.listeners = {
        stateChange: [],
        hudChange: [],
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
    }

    init() {
      this._attachEvents();
      this.setState(GameState.TITLE);
      this._emitHud();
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
      this.listeners.stateChange.forEach((cb) => cb(nextState, prevState));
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
      this.world.entities.length = 0;
      this.world.threads.length = 0;
      this.world.particles.length = 0;
      this._emitHud();
    }

    toggleDebug() {
      this.renderer.showDebug = !this.renderer.showDebug;
      return this.renderer.showDebug;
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

      // Smooth FPS readout sampled every 250ms
      this.metrics.fpsTimer += rawDt;
      this.metrics.fpsFrames += 1;
      if (this.metrics.fpsTimer >= 0.25) {
        this.metrics.fps = this.metrics.fpsFrames / this.metrics.fpsTimer;
        this.metrics.fpsTimer = 0;
        this.metrics.fpsFrames = 0;
      }

      // Fixed-timestep simulation accumulator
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

      // Subtle ambient rosette & bobbin motion
      const speed =
        this.state === GameState.PLAYING
          ? Config.kaleido.playingRotationSpeed
          : Config.kaleido.baseRotationSpeed;

      this.kaleido.angle = (this.kaleido.angle + speed * dt) % (Math.PI * 2);
      this.kaleido.pulse += dt * (this.state === GameState.PLAYING ? 2.4 : 1.4);

      // Drift ambient motes along circular orbits
      const motes = this.world.motes;
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.angle += m.orbitSpeed * dt;
      }

      // Notify Phase 2+ gameplay subsystems
      this.listeners.update.forEach((cb) => cb(dt, this));
    }

    _createAmbientMotes(count) {
      const palette = Config.palette.threads;
      const maxR = Config.world.arenaRadius * 1.18;
      const minR = Config.world.innerRingRadius * 1.1;
      const motes = [];

      for (let i = 0; i < count; i++) {
        // Deterministic-feeling spread without clustering
        const seed = (i + 1) * 1.6180339;
        const frac = seed - Math.floor(seed);
        motes.push({
          angle: (i / count) * Math.PI * 2 + frac * 0.4,
          radius: minR + frac * (maxR - minR),
          size: 1.4 + (i % 3) * 0.9,
          orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.04 + frac * 0.08),
          twinkleSpeed: 1.2 + frac * 2.2,
          phase: i * 0.9,
          alpha: 0.25 + frac * 0.45,
          color: i % 4 === 0 ? Config.palette.brass : palette[i % palette.length],
        });
      }

      return motes;
    }

    _emitHud() {
      this.listeners.hudChange.forEach((cb) => cb({ ...this.hud }));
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
    }

    _handleResize() {
      this.renderer.resize();
    }

    _handleKeyDown(event) {
      const key = event.key.toLowerCase();
      this.input.keys.add(key);

      if (event.repeat) return;

      if (key === "p") {
        this.togglePause();
      } else if (key === "d") {
        this.toggleDebug();
        const debugBtn = document.getElementById("btn-debug");
        if (debugBtn) {
          debugBtn.setAttribute("aria-pressed", String(this.renderer.showDebug));
        }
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
    }

    _handlePointerDown(event) {
      this._handlePointerMove(event);
      this.input.pointer.down = true;
    }

    _handlePointerUp() {
      this.input.pointer.down = false;
    }

    _handlePointerLeave() {
      this.input.pointer.inside = false;
      this.input.pointer.down = false;
    }
  }

  KB.GameEngine = GameEngine;
})(window);

/**
 * Kaleido Bobbin — Application Bootstrap (Phase 1)
 * Connects DOM controls, overlays, and HUD elements to Renderer and GameEngine.
 */
(function (global) {
  "use strict";

  const KB = global.KaleidoBobbin;

  function boot() {
    const canvas = document.getElementById("game-canvas");
    const stageFrame = document.getElementById("stage-frame");

    const overlayTitle = document.getElementById("overlay-title");
    const overlayPause = document.getElementById("overlay-pause");
    const hudScore = document.getElementById("hud-score");
    const hudLevel = document.getElementById("hud-level");
    const hudState = document.getElementById("hud-state");
    const stateDot = document.getElementById("state-dot");

    const btnStart = document.getElementById("btn-start");
    const btnPause = document.getElementById("btn-pause");
    const btnPauseIcon = document.getElementById("btn-pause-icon");
    const btnResume = document.getElementById("btn-resume");
    const btnReturnTitle = document.getElementById("btn-return-title");
    const btnDebug = document.getElementById("btn-debug");

    const renderer = new KB.Renderer(canvas, stageFrame);
    const engine = new KB.GameEngine(renderer);

    // Sync HUD values
    engine.on("hudChange", (hud) => {
      hudScore.textContent = String(hud.score);
      hudLevel.textContent = String(hud.level);
    });

    // Sync overlays and state badge with GameState
    engine.on("stateChange", (state) => {
      const { GameState } = KB;
      overlayTitle.hidden = state !== GameState.TITLE;
      overlayPause.hidden = state !== GameState.PAUSED;

      const labelMap = {
        [GameState.BOOT]: "BOOT",
        [GameState.TITLE]: "READY",
        [GameState.PLAYING]: "PLAYING",
        [GameState.PAUSED]: "PAUSED",
        [GameState.GAME_OVER]: "DONE",
      };
      hudState.textContent = labelMap[state] || state;
      stateDot.dataset.state = state;

      const inSession = state === GameState.PLAYING || state === GameState.PAUSED;
      btnPause.hidden = !inSession;
      btnPauseIcon.innerHTML = state === GameState.PAUSED ? "&#9654;" : "&#10074;&#10074;";
    });

    // Wire buttons
    btnStart.addEventListener("click", () => engine.startGame());
    btnPause.addEventListener("click", () => engine.togglePause());
    btnResume.addEventListener("click", () => engine.togglePause());
    btnReturnTitle.addEventListener("click", () => engine.returnToTitle());
    btnDebug.addEventListener("click", () => {
      const active = engine.toggleDebug();
      btnDebug.setAttribute("aria-pressed", String(active));
    });

    // Expose active instance for easy inspection / Phase 2 development
    KB.instance = { engine, renderer };

    engine.init();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})(window);

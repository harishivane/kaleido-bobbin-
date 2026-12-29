/**
 * Kaleido Bobbin — Application Bootstrap (Phase 2)
 * Connects DOM controls, overlays, HUD badges, and puzzle-area inspector to Renderer & GameEngine.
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
    const zoneBar = document.getElementById("zone-bar");
    const zoneText = document.getElementById("zone-text");

    const btnStart = document.getElementById("btn-start");
    const btnPause = document.getElementById("btn-pause");
    const btnPauseIcon = document.getElementById("btn-pause-icon");
    const btnResume = document.getElementById("btn-resume");
    const btnReturnTitle = document.getElementById("btn-return-title");
    const btnAxes = document.getElementById("btn-axes");
    const btnGuides = document.getElementById("btn-guides");
    const btnDebug = document.getElementById("btn-debug");

    const renderer = new KB.Renderer(canvas, stageFrame);
    const engine = new KB.GameEngine(renderer);

    engine.on("hudChange", (hud) => {
      hudScore.textContent = String(hud.score);
      hudLevel.textContent = String(hud.level);
    });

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
      zoneBar.hidden = state !== GameState.PLAYING;
    });

    engine.on("uiChange", (ui) => {
      btnAxes.setAttribute("aria-pressed", String(ui.showAxes));
      btnGuides.setAttribute("aria-pressed", String(ui.showPuzzleGuides));
      btnDebug.setAttribute("aria-pressed", String(ui.showDebug));

      if (ui.activePane && engine.world.roseWindow) {
        const p = ui.activePane;
        const roleLabel =
          p.role === "source"
            ? "Pattern Template"
            : p.role === "target"
              ? "Puzzle Slot"
              : "Mirror Keystone";
        const colorSpec = engine.world.roseWindow.getColorSpec(p.targetColorId);
        const swatchInfo = p.role === "target" ? "Awaiting thread" : colorSpec.name;
        zoneText.textContent = `${p.label} · ${roleLabel} · ${swatchInfo}`;
      } else if (ui.summary) {
        zoneText.textContent = `${ui.summary.total} glass panes · ${ui.summary.target} puzzle slots · Hover to inspect symmetry`;
      }
    });

    btnStart.addEventListener("click", () => engine.startGame());
    btnPause.addEventListener("click", () => engine.togglePause());
    btnResume.addEventListener("click", () => engine.togglePause());
    btnReturnTitle.addEventListener("click", () => engine.returnToTitle());
    btnAxes.addEventListener("click", () => engine.toggleAxes());
    btnGuides.addEventListener("click", () => engine.togglePuzzleGuides());
    btnDebug.addEventListener("click", () => engine.toggleDebug());

    KB.instance = { engine, renderer };

    engine.init();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})(window);

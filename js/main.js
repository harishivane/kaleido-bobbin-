/**
 * Kaleido Bobbin — Application Bootstrap (Phase 3)
 * Connects Title screen, Instructions modal, Puzzle Areas panel, HUD, and overlays
 * to Renderer and GameEngine.
 */
(function (global) {
  "use strict";

  const KB = global.KaleidoBobbin;

  function boot() {
    const canvas = document.getElementById("game-canvas");
    const stageFrame = document.getElementById("stage-frame");

    const overlayTitle = document.getElementById("overlay-title");
    const overlayInstructions = document.getElementById("overlay-instructions");
    const overlayPause = document.getElementById("overlay-pause");

    const hudScore = document.getElementById("hud-score");
    const hudLevel = document.getElementById("hud-level");
    const hudState = document.getElementById("hud-state");
    const stateDot = document.getElementById("state-dot");

    const zonesPanel = document.getElementById("puzzle-areas-panel");
    const zonesList = document.getElementById("zones-list");
    const zonesTotalProgress = document.getElementById("zones-total-progress");
    const btnClearZone = document.getElementById("btn-clear-zone");

    const zoneBar = document.getElementById("zone-bar");
    const zoneDot = document.getElementById("zone-dot");
    const zoneText = document.getElementById("zone-text");

    const btnStart = document.getElementById("btn-start");
    const btnInstructions = document.getElementById("btn-instructions");
    const btnHudHelp = document.getElementById("btn-hud-help");
    const btnPauseHelp = document.getElementById("btn-pause-help");
    const btnCloseInstructions = document.getElementById("btn-close-instructions");
    const btnInstructionsBack = document.getElementById("btn-instructions-back");
    const btnInstructionsPlay = document.getElementById("btn-instructions-play");

    const btnPause = document.getElementById("btn-pause");
    const btnPauseIcon = document.getElementById("btn-pause-icon");
    const btnResume = document.getElementById("btn-resume");
    const btnReturnTitle = document.getElementById("btn-return-title");
    const btnAxes = document.getElementById("btn-axes");
    const btnGuides = document.getElementById("btn-guides");
    const btnDebug = document.getElementById("btn-debug");

    const renderer = new KB.Renderer(canvas, stageFrame);
    const engine = new KB.GameEngine(renderer);

    // Build clickable Puzzle Areas zone chips
    const zoneChips = new Map();
    (KB.Config.puzzleZones || []).forEach((zone) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "zone-chip";
      chip.style.setProperty("--zone-accent", zone.accent);
      chip.setAttribute("aria-pressed", "false");
      chip.title = `${zone.name}: ${zone.description}`;

      const code = document.createElement("span");
      code.className = "zone-chip-code";
      code.textContent = zone.code;

      const name = document.createElement("span");
      name.className = "zone-chip-name";
      name.textContent = zone.shortName;

      const count = document.createElement("span");
      count.className = "zone-chip-count";
      count.textContent = "0/0";

      chip.appendChild(code);
      chip.appendChild(name);
      chip.appendChild(count);

      chip.addEventListener("click", () => engine.toggleZone(zone.id));
      zonesList.appendChild(chip);
      zoneChips.set(zone.id, { chip, count });
    });

    function syncOverlays() {
      const { GameState } = KB;
      const state = engine.state;
      const helpOpen = engine.ui.showInstructions;

      overlayInstructions.hidden = !helpOpen;
      overlayTitle.hidden = helpOpen || state !== GameState.TITLE;
      overlayPause.hidden = helpOpen || state !== GameState.PAUSED;

      zonesPanel.hidden = helpOpen || state !== GameState.PLAYING;
      zoneBar.hidden = helpOpen || state !== GameState.PLAYING;

      // Hide "Play Now" button inside Instructions when already playing/paused
      const inSession = state === GameState.PLAYING || state === GameState.PAUSED;
      btnInstructionsPlay.hidden = inSession;
      btnInstructionsBack.textContent = inSession ? "Back to Game" : "Back";
    }

    engine.on("hudChange", (hud) => {
      hudScore.textContent = String(hud.score);
      hudLevel.textContent = String(hud.level);
    });

    engine.on("stateChange", (state) => {
      const { GameState } = KB;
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
      syncOverlays();
    });

    engine.on("uiChange", (ui) => {
      btnAxes.setAttribute("aria-pressed", String(ui.showAxes));
      btnGuides.setAttribute("aria-pressed", String(ui.showPuzzleGuides));
      btnDebug.setAttribute("aria-pressed", String(ui.showDebug));
      syncOverlays();

      // Update Puzzle Areas counts & pressed states
      if (ui.summary) {
        zonesTotalProgress.textContent = `${ui.summary.filled}/${ui.summary.target}`;
      }
      (ui.zoneStats || []).forEach((stat) => {
        const entry = zoneChips.get(stat.id);
        if (!entry) return;
        entry.chip.setAttribute("aria-pressed", String(ui.activeZoneId === stat.id));
        entry.count.textContent = `${stat.filled}/${stat.target}`;
      });
      btnClearZone.hidden = !ui.activeZoneId;

      // Bottom inspector status pill
      const rw = engine.world.roseWindow;
      if (ui.activePane && rw) {
        const p = ui.activePane;
        const zone = rw.getZoneMeta(p.ring);
        const roleLabel =
          p.role === "source"
            ? "Pattern Template"
            : p.role === "target"
              ? "Puzzle Slot"
              : "Mirror Keystone";
        const colorSpec = rw.getColorSpec(p.targetColorId);
        const swatchInfo = p.role === "target" ? "Awaiting thread" : colorSpec.name;
        const zonePrefix = zone ? `Zone ${zone.code} · ` : "";
        zoneDot.style.background = zone ? zone.accent : "#4ecdc4";
        zoneDot.style.boxShadow = zone ? `0 0 8px ${zone.glow}` : "0 0 8px rgba(78, 205, 196, 0.85)";
        zoneText.textContent = `${zonePrefix}${p.label} · ${roleLabel} · ${swatchInfo}`;
      } else if (ui.activeZoneId && rw) {
        const zone = rw.getZoneMeta(ui.activeZoneId);
        zoneDot.style.background = zone ? zone.accent : "#4ecdc4";
        zoneDot.style.boxShadow = zone ? `0 0 8px ${zone.glow}` : "0 0 8px rgba(78, 205, 196, 0.85)";
        zoneText.textContent = zone
          ? `Zone ${zone.code} (${zone.name}) — ${zone.description}`
          : "Focused puzzle zone";
      } else if (ui.summary) {
        zoneDot.style.background = "#4ecdc4";
        zoneDot.style.boxShadow = "0 0 8px rgba(78, 205, 196, 0.85)";
        zoneText.textContent = `${ui.summary.total} glass panes · ${ui.summary.target} puzzle slots · Hover to inspect symmetry`;
      }
    });

    btnStart.addEventListener("click", () => engine.startGame());
    btnInstructions.addEventListener("click", () => engine.openInstructions());
    btnHudHelp.addEventListener("click", () => engine.toggleInstructions());
    btnPauseHelp.addEventListener("click", () => engine.openInstructions());
    btnCloseInstructions.addEventListener("click", () => engine.closeInstructions());
    btnInstructionsBack.addEventListener("click", () => engine.closeInstructions());
    btnInstructionsPlay.addEventListener("click", () => engine.startGame());
    btnClearZone.addEventListener("click", () => engine.setActiveZone(null));

    // Clicking outside the instructions card closes the modal
    overlayInstructions.addEventListener("click", (event) => {
      if (event.target === overlayInstructions) {
        engine.closeInstructions();
      }
    });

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

/**
 * Kaleido Bobbin — Application Bootstrap (Phase 4)
 * Connects Title screen, Instructions modal, Puzzle Areas panel,
 * Shared Bobbins tray (shapes, rotation, mirror share, connection points), and HUD.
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
    const overlayVictory = document.getElementById("overlay-victory");

    const valMatched = document.getElementById("val-matched");
    const valMisaligned = document.getElementById("val-misaligned");
    const valMismatch = document.getElementById("val-mismatch");
    const btnCheckSymmetry = document.getElementById("btn-check-symmetry");

    const victoryEyebrow = document.getElementById("victory-eyebrow");
    const victoryTitle = document.getElementById("victory-title");
    const failureMessage = document.getElementById("failure-message");
    const victoryScore = document.getElementById("victory-score");
    const victoryMatched = document.getElementById("victory-matched");
    const victoryTime = document.getElementById("victory-time");
    const btnNextLevel = document.getElementById("btn-next-level");
    const btnInstantRestart = document.getElementById("btn-instant-restart");
    const btnPlayAgain = document.getElementById("btn-play-again");
    const btnVictoryTitle = document.getElementById("btn-victory-title");

    const hudScore = document.getElementById("hud-score");
    const hudLevel = document.getElementById("hud-level");
    const hudState = document.getElementById("hud-state");
    const stateDot = document.getElementById("state-dot");
    const hudEnergyPill = document.getElementById("hud-energy-pill");
    const hudEnergyFill = document.getElementById("hud-energy-fill");
    const hudEnergyText = document.getElementById("hud-energy-text");
    const hudWindText = document.getElementById("hud-wind-text");

    const zonesPanel = document.getElementById("puzzle-areas-panel");
    const zonesList = document.getElementById("zones-list");
    const zonesTotalProgress = document.getElementById("zones-total-progress");
    const btnClearZone = document.getElementById("btn-clear-zone");

    const bobbinsPanel = document.getElementById("bobbins-panel");
    const bobbinsList = document.getElementById("bobbins-list");
    const bobbinAngleBadge = document.getElementById("bobbin-angle");
    const btnRotateLeft = document.getElementById("btn-rot-left");
    const btnRotateRight = document.getElementById("btn-rot-right");
    const btnBobbinColor = document.getElementById("btn-bobbin-color");
    const btnBobbinColorSwatch = document.getElementById("btn-bobbin-color-swatch");
    const btnBobbinColorName = document.getElementById("btn-bobbin-color-name");
    const btnToggleMirror = document.getElementById("btn-toggle-mirror");
    const btnTogglePins = document.getElementById("btn-toggle-pins");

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
    const btnConnections = document.getElementById("btn-connections");
    const btnWind = document.getElementById("btn-wind");
    const btnSound = document.getElementById("btn-sound");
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

    // Build clickable Shared Bobbin shape cards with crisp SVG icons & pin dots
    const bobbinChips = new Map();
    const shapeOrder = KB.ShapeOrder || [];
    const shapesMap = KB.SharedShapes || {};
    shapeOrder.forEach((shapeId) => {
      const shape = shapesMap[shapeId];
      if (!shape) return;
      const defaultColor = KB.Config.stainedGlass.find((c) => c.id === shape.defaultColorId) || KB.Config.stainedGlass[0];

      const card = document.createElement("button");
      card.type = "button";
      card.className = "bobbin-card";
      card.setAttribute("aria-pressed", "false");
      card.title = `${shape.name} (${shape.symmetryMode}) — ${shape.pins.length} connection points`;

      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("viewBox", "-24 -22 48 44");
      svg.setAttribute("width", "38");
      svg.setAttribute("height", "34");
      svg.setAttribute("aria-hidden", "true");
      svg.classList.add("bobbin-preview-svg");

      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("d", shape.svgPath);
      path.setAttribute("fill", defaultColor.mid);
      path.setAttribute("stroke", "#f9e3a8");
      path.setAttribute("stroke-width", "1.6");
      svg.appendChild(path);

      // Tiny connection-point dots in the icon
      shape.pins.forEach((pin) => {
        const dot = document.createElementNS(svgNS, "circle");
        dot.setAttribute("cx", String(pin.x * 16));
        dot.setAttribute("cy", String(pin.y * 16));
        dot.setAttribute("r", "2.1");
        dot.setAttribute("fill", pin.role === "outer" ? "#f9e3a8" : pin.role === "inner" ? "#ef6f6c" : "#4ecdc4");
        svg.appendChild(dot);
      });

      const meta = document.createElement("div");
      meta.className = "bobbin-card-meta";

      const title = document.createElement("span");
      title.className = "bobbin-card-name";
      title.textContent = shape.shortName;

      const sub = document.createElement("span");
      sub.className = "bobbin-card-sub";
      sub.textContent = `${shape.pins.length} pts · ${Math.round((shape.rotationStep * 180) / Math.PI)}°`;

      meta.appendChild(title);
      meta.appendChild(sub);
      card.appendChild(svg);
      card.appendChild(meta);

      card.addEventListener("click", () => engine.selectBobbinShape(shape.id));
      bobbinsList.appendChild(card);
      bobbinChips.set(shape.id, { card, path });
    });

    function syncOverlays() {
      const { GameState } = KB;
      const state = engine.state;
      const helpOpen = engine.ui.showInstructions;

      overlayInstructions.hidden = !helpOpen;
      overlayTitle.hidden = helpOpen || state !== GameState.TITLE;
      overlayPause.hidden = helpOpen || state !== GameState.PAUSED;
      overlayVictory.hidden = helpOpen || state !== GameState.GAME_OVER;

      zonesPanel.hidden = helpOpen || state !== GameState.PLAYING;
      bobbinsPanel.hidden = helpOpen || state !== GameState.PLAYING;
      zoneBar.hidden = helpOpen || state !== GameState.PLAYING;

      const inSession = state === GameState.PLAYING || state === GameState.PAUSED;
      btnInstructionsPlay.hidden = inSession;
      btnInstructionsBack.textContent = inSession ? "Back to Game" : "Back";
    }

    function formatTime(totalSec) {
      const s = Math.max(0, Math.floor(totalSec || 0));
      const m = Math.floor(s / 60);
      const rem = s % 60;
      return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
    }

    engine.on("hudChange", (hud) => {
      hudScore.textContent = String(hud.score);
      const totalLevels = KB.Levels ? KB.Levels.length : 6;
      hudLevel.textContent = `${hud.level}/${totalLevels}`;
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
      if (state === GameState.GAME_OVER && engine.world.validator) {
        const vr = engine.world.validator.lastReport;
        const isFailure = engine.ui.outcome === "failure";
        const hasNext = !isFailure && engine.world.levels ? engine.world.levels.hasNextLevel() : false;
        const lvl = engine.world.levels ? engine.world.levels.getCurrentLevel() : null;

        if (victoryEyebrow) {
          victoryEyebrow.textContent = isFailure ? "Spool Exhausted" : "Rose Window Restored";
        }
        if (victoryTitle) {
          victoryTitle.textContent = isFailure
            ? "Pattern Incomplete"
            : hasNext
              ? `Spool ${lvl ? lvl.number : 1} Complete`
              : "Symmetry Complete";
        }
        if (failureMessage) {
          failureMessage.hidden = !isFailure;
          failureMessage.textContent = engine.ui.failureMessage || "";
        }
        if (btnNextLevel) {
          btnNextLevel.hidden = !hasNext;
        }
        if (btnInstantRestart) {
          btnInstantRestart.hidden = false;
        }
        victoryScore.textContent = String(vr.score);
        victoryMatched.textContent = `${vr.matchedCount}/${vr.totalTargets}`;
        victoryTime.textContent = formatTime(engine.sessionElapsed);
      }
      syncOverlays();
    });

    engine.on("uiChange", (ui) => {
      btnAxes.setAttribute("aria-pressed", String(ui.showAxes));
      btnGuides.setAttribute("aria-pressed", String(ui.showPuzzleGuides));
      btnConnections.setAttribute("aria-pressed", String(ui.showConnectionPoints));
      if (btnWind && ui.windSummary) {
        btnWind.setAttribute("aria-pressed", String(ui.windSummary.enabled));
      }
      if (hudWindText && ui.windSummary) {
        const ws = ui.windSummary;
        hudWindText.textContent = ws.enabled ? `${ws.tidePhase} ${ws.angleDeg}°` : "OFF";
      }
      if (hudEnergyPill && ui.energySummary) {
        const es = ui.energySummary;
        hudEnergyFill.style.width = `${es.percent}%`;
        hudEnergyText.textContent = es.exhausted ? "EMPTY" : `${es.percent}%`;
        hudEnergyPill.dataset.state = es.exhausted ? "exhausted" : es.low ? "low" : "ok";
      }
      btnDebug.setAttribute("aria-pressed", String(ui.showDebug));
      syncOverlays();

      const vr = ui.validation;
      if (vr) {
        zonesTotalProgress.textContent = `${vr.matchedCount}/${vr.totalTargets}`;
        valMatched.textContent = String(vr.matchedCount);
        valMisaligned.textContent = String(vr.misalignedCount);
        valMismatch.textContent = String(vr.mismatchCount);
      } else if (ui.levelInfo) {
        zoneDot.style.background = "#4ecdc4";
        zoneDot.style.boxShadow = "0 0 8px rgba(78, 205, 196, 0.85)";
        zoneText.textContent = ui.levelInfo.guideTip;
      } else if (ui.summary) {
        zonesTotalProgress.textContent = `${ui.summary.filled}/${ui.summary.target}`;
      }
      (ui.zoneStats || []).forEach((stat) => {
        const entry = zoneChips.get(stat.id);
        if (!entry) return;
        const zoneDone = vr && vr.completedZones.includes(stat.id);
        entry.chip.setAttribute("aria-pressed", String(ui.activeZoneId === stat.id));
        entry.chip.dataset.complete = zoneDone ? "true" : "false";
        entry.count.textContent = zoneDone ? "✓" : `${stat.filled}/${stat.target}`;
      });
      btnClearZone.hidden = !ui.activeZoneId;

      // Sync Shared Bobbins tray
      if (ui.bobbinSummary) {
        const b = ui.bobbinSummary;
        bobbinAngleBadge.textContent = `${b.activeAngleDeg}°`;
        btnToggleMirror.setAttribute("aria-pressed", String(b.mirrorEnabled));
        btnTogglePins.setAttribute("aria-pressed", String(ui.showConnectionPoints));

        const colorId = b.activeColorId || ui.activeBobbinColorId;
        const activeColor = KB.Config.stainedGlass.find((c) => c.id === colorId) || KB.Config.stainedGlass[0];
        btnBobbinColorSwatch.style.background = activeColor.mid;
        btnBobbinColorName.textContent = activeColor.name;

        bobbinChips.forEach((entry, id) => {
          const isActive = id === b.activeShapeId;
          entry.card.setAttribute("aria-pressed", String(isActive));
          if (isActive) {
            entry.path.setAttribute("fill", activeColor.mid);
          }
        });
      }

      // Bottom inspector status pill (prioritizes exhausted energy & validation feedback!)
      const rw = engine.world.roseWindow;
      const bSum = ui.bobbinSummary;
      const eSum = ui.energySummary;
      if (eSum && eSum.exhausted && eSum.blockedReason) {
        zoneDot.style.background = "#ef6f6c";
        zoneDot.style.boxShadow = "0 0 8px rgba(239, 111, 108, 0.9)";
        zoneText.textContent = eSum.blockedReason;
      } else if (bSum && bSum.selectedBobbinId) {
        const sStat = ui.selectedStatus;
        const badgeColor =
          sStat && sStat.status === "matched"
            ? "#4ecdc4"
            : sStat && sStat.status === "misaligned"
              ? "#f3c669"
              : sStat && sStat.status === "mismatch"
                ? "#ef6f6c"
                : "#f9e3a8";
        const diag = sStat ? ` · ${sStat.hint}` : "";
        zoneDot.style.background = badgeColor;
        zoneDot.style.boxShadow = `0 0 8px ${badgeColor}`;
        zoneText.textContent = `Selected ${bSum.activeShapeId} @ ${bSum.activeAngleDeg}°${diag}`;
      } else if (ui.activePane && rw) {
        const p = ui.activePane;
        const zone = rw.getZoneMeta(p.ring);
        const slotStat = ui.activeSlotStatus;
        const roleLabel =
          p.role === "source"
            ? "Template"
            : p.role === "target"
              ? "Puzzle Slot"
              : "Keystone";
        const diag =
          slotStat && slotStat.status !== "empty"
            ? ` · ${slotStat.status.toUpperCase()}: ${slotStat.hint}`
            : bSum && bSum.activeMatches > 0
              ? ` · ${bSum.activeMatches} links`
              : "";
        const zonePrefix = zone ? `Zone ${zone.code} · ` : "";
        const dotColor =
          slotStat && slotStat.status === "matched"
            ? "#4ecdc4"
            : slotStat && slotStat.status === "misaligned"
              ? "#f3c669"
              : slotStat && slotStat.status === "mismatch"
                ? "#ef6f6c"
                : zone
                  ? zone.accent
                  : "#4ecdc4";
        zoneDot.style.background = dotColor;
        zoneDot.style.boxShadow = `0 0 8px ${dotColor}`;
        zoneText.textContent = `${zonePrefix}${p.label} · ${roleLabel}${diag}`;
      } else if (ui.activeZoneId && rw) {
        const zone = rw.getZoneMeta(ui.activeZoneId);
        zoneDot.style.background = zone ? zone.accent : "#4ecdc4";
        zoneDot.style.boxShadow = zone ? `0 0 8px ${zone.glow}` : "0 0 8px rgba(78, 205, 196, 0.85)";
        zoneText.textContent = zone
          ? `Zone ${zone.code} (${zone.name}) — ${zone.description}`
          : "Focused puzzle zone";
      } else if (ui.levelInfo) {
        zoneDot.style.background = "#4ecdc4";
        zoneDot.style.boxShadow = "0 0 8px rgba(78, 205, 196, 0.85)";
        zoneText.textContent = ui.levelInfo.guideTip;
      } else if (ui.summary) {
        zoneDot.style.background = "#4ecdc4";
        zoneDot.style.boxShadow = "0 0 8px rgba(78, 205, 196, 0.85)";
        zoneText.textContent = `${ui.summary.filled}/${ui.summary.target} slots · WASD/Arrows move · Q/E or wheel rotate · Drag placed bobbins`;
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

    btnRotateLeft.addEventListener("click", () => engine.rotateActiveBobbin(-1));
    btnRotateRight.addEventListener("click", () => engine.rotateActiveBobbin(1));
    btnBobbinColor.addEventListener("click", () => engine.cycleBobbinColor(1));
    btnToggleMirror.addEventListener("click", () => engine.toggleBobbinMirror());
    btnTogglePins.addEventListener("click", () => engine.toggleConnectionPoints());
    btnCheckSymmetry.addEventListener("click", () => engine.triggerValidationPulse());
    if (btnNextLevel) btnNextLevel.addEventListener("click", () => engine.nextLevel());
    if (btnInstantRestart) btnInstantRestart.addEventListener("click", () => engine.restartLevel());
    btnPlayAgain.addEventListener("click", () => engine.startGame());
    btnVictoryTitle.addEventListener("click", () => engine.returnToTitle());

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
    btnConnections.addEventListener("click", () => engine.toggleConnectionPoints());
    if (btnWind) btnWind.addEventListener("click", () => engine.toggleWind());
    if (btnSound) {
      btnSound.addEventListener("click", () => {
        if (!engine.world.audio) return;
        const muted = engine.world.audio.toggleMute();
        btnSound.setAttribute("aria-pressed", String(!muted));
      });
    }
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

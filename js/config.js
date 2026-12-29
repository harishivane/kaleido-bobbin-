/**
 * Kaleido Bobbin — Configuration & Constants (Phase 1)
 * Defines logical coordinate space, timing, palette, symmetry defaults, and states.
 */
(function (global) {
  "use strict";

  const KB = (global.KaleidoBobbin = global.KaleidoBobbin || {});

  KB.GameState = Object.freeze({
    BOOT: "BOOT",
    TITLE: "TITLE",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    GAME_OVER: "GAME_OVER",
  });

  KB.Config = Object.freeze({
    title: "Kaleido Bobbin",
    version: "0.1.0-phase1",

    // Logical reference arena (centered at world origin 0, 0)
    world: Object.freeze({
      width: 960,
      height: 720,
      arenaRadius: 280,
      innerRingRadius: 92,
      bobbinRadius: 48,
    }),

    // Fixed-timestep simulation parameters
    timing: Object.freeze({
      fixedDt: 1 / 60,
      maxFrameDt: 0.05,
      maxStepsPerFrame: 5,
    }),

    // Canvas / DPR configuration
    canvas: Object.freeze({
      maxDpr: 2,
      alpha: false,
      desynchronized: false,
    }),

    // Kaleidoscope symmetry defaults
    kaleido: Object.freeze({
      segments: 8,
      mirror: true,
      baseRotationSpeed: 0.22,
      playingRotationSpeed: 0.42,
      ambientMoteCount: 36,
    }),

    // Atelier silk & brass color palette
    palette: Object.freeze({
      bgCenter: "#221a3b",
      bgMid: "#161128",
      bgEdge: "#0d0a18",
      vignette: "rgba(6, 4, 12, 0.55)",

      brass: "#e8c576",
      brassSoft: "rgba(232, 197, 118, 0.26)",
      brassFaint: "rgba(232, 197, 118, 0.1)",
      ivory: "#f7f1e3",
      muted: "#bfb6d4",

      threads: Object.freeze([
        "#ef6f6c", // vermilion coral
        "#f3c669", // marigold gold
        "#4ecdc4", // peacock teal
        "#9b72f2", // amethyst plum
        "#6ba3ff", // cobalt silk
        "#f78fb3", // rosewood pink
      ]),
    }),
  });
})(window);

/**
 * Kaleido Bobbin — Configuration & Constants (Phase 2)
 * Defines logical coordinate space, timing, palette, symmetry defaults,
 * stained-glass jewel colors, and rose window ring geometry.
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
    version: "0.3.0-phase3",

    // Logical reference arena (centered at world origin 0, 0)
    world: Object.freeze({
      width: 960,
      height: 720,
      arenaRadius: 296,
      innerRingRadius: 62,
      bobbinRadius: 46,
    }),

    // Named puzzle areas corresponding to the concentric rose window rings
    puzzleZones: Object.freeze([
      Object.freeze({
        id: "inner",
        code: "I",
        name: "Inner Collar",
        shortName: "Collar",
        description: "Scalloped petals encircling the central bobbin.",
        accent: "#f3c669",
        glow: "rgba(243, 198, 105, 0.55)",
      }),
      Object.freeze({
        id: "lancet",
        code: "II",
        name: "Gothic Lancets",
        shortName: "Lancets",
        description: "Paired arched windows mirroring across each sector.",
        accent: "#ef6f6c",
        glow: "rgba(239, 111, 108, 0.52)",
      }),
      Object.freeze({
        id: "medallion",
        code: "III",
        name: "Crown Medallions",
        shortName: "Medallions",
        description: "Jewel rose circles seated along the main symmetry axes.",
        accent: "#4ecdc4",
        glow: "rgba(78, 205, 196, 0.55)",
      }),
      Object.freeze({
        id: "crown",
        code: "IV",
        name: "Outer Kites",
        shortName: "Kites",
        description: "Diamond filler panes framing the outer border.",
        accent: "#9b72f2",
        glow: "rgba(155, 114, 242, 0.52)",
      }),
    ]),

    // Architectural ring radii for the stained-glass rose window
    roseWindow: Object.freeze({
      oculusRadius: 56,
      innerInner: 64,
      innerOuter: 112,
      lancetInner: 120,
      lancetOuter: 196,
      crownInner: 204,
      crownOuter: 262,
      frameInner: 266,
      frameOuter: 296,
      leadWidth: 4.2,
      fineLeadWidth: 2.4,
      // Primary horizontal + vertical mirror plane (sectors 0..3 = source, 4..7 = target)
      sourceSectorCount: 4,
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
      baseRotationSpeed: 0.06,
      playingRotationSpeed: 0.0,
      ambientMoteCount: 42,
      showAxesByDefault: true,
      showPuzzleGuidesByDefault: true,
      showConnectionPointsByDefault: true,
    }),

    // Shared bobbin & connection-point defaults (Phase 4/5)
    bobbinSystem: Object.freeze({
      snapDistance: 28,
      connectRadius: 34,
      defaultRotationStep: Math.PI / 4, // 45 deg for 8-fold symmetry
      fineRotationStep: Math.PI / 12, // 15 deg fine rotation (Shift + Q/E or Shift + Wheel)
      rotationEaseSpeed: 12,
      moveSpeed: 210, // logical px / sec for WASD / Arrow movement
      fineMoveMultiplier: 0.35, // hold Shift for precision nudge
      moveBoundsRadius: 276, // keeps movable bobbins inside the outer stone frame
      pinRadius: 3.4,
      socketRadius: 4.0,
    }),

    // Wind-driven moment & rotational physics (Phase 8)
    wind: Object.freeze({
      enabledByDefault: true,
      baseAngle: -Math.PI / 6, // -30 deg (blowing ENE)
      baseStrength: 0.55, // 0..1 normalized
      gustAmplitude: 0.25,
      gustFrequency: 0.85,
      driftSpeed: 26, // max translational drift px/s on free bobbins
      torqueFactor: 1.45, // rotational moment strength (rad/s^2)
      angularDamping: 0.92,
      streakCount: 28,
      ebbDuration: 7.0, // seconds per Ebb interval
      floodDuration: 7.0, // seconds per Flood interval
      ebbStrengthScale: 0.55,
      floodStrengthScale: 1.25,
    }),

    // Spool energy system (Phase 9)
    spoolEnergy: Object.freeze({
      max: 100,
      placeCost: 6,
      rotateCost: 2,
      moveCostPerSec: 10,
      colorCost: 1,
      lowThreshold: 25,
    }),

    // Backlit cathedral stained-glass jewel tones
    stainedGlass: Object.freeze([
      Object.freeze({
        id: "ruby",
        name: "Ruby Rose",
        core: "#ff8c82",
        mid: "#df3f57",
        deep: "#6e132c",
        glow: "rgba(239, 71, 95, 0.55)",
      }),
      Object.freeze({
        id: "amber",
        name: "Amber Gold",
        core: "#ffe694",
        mid: "#e5a031",
        deep: "#7a440c",
        glow: "rgba(243, 190, 72, 0.55)",
      }),
      Object.freeze({
        id: "emerald",
        name: "Peacock Teal",
        core: "#8ef4ea",
        mid: "#1da9a0",
        deep: "#0a454d",
        glow: "rgba(56, 204, 193, 0.52)",
      }),
      Object.freeze({
        id: "sapphire",
        name: "Cobalt Sapphire",
        core: "#9ec8ff",
        mid: "#3068d4",
        deep: "#11225e",
        glow: "rgba(74, 134, 245, 0.52)",
      }),
      Object.freeze({
        id: "amethyst",
        name: "Amethyst Plum",
        core: "#dfc1ff",
        mid: "#874fd9",
        deep: "#341463",
        glow: "rgba(155, 114, 242, 0.52)",
      }),
      Object.freeze({
        id: "rosewood",
        name: "Rosewood Quartz",
        core: "#ffb8d2",
        mid: "#d6528f",
        deep: "#5e153c",
        glow: "rgba(235, 108, 166, 0.5)",
      }),
    ]),

    // Atelier stone, lead & brass color palette
    palette: Object.freeze({
      bgCenter: "#231a3d",
      bgMid: "#141024",
      bgEdge: "#090713",
      vignette: "rgba(4, 3, 10, 0.62)",

      stoneLight: "#3b3252",
      stoneMid: "#241e38",
      stoneDark: "#120e21",
      leadCame: "#0e0a1a",
      leadHighlight: "rgba(255, 245, 220, 0.2)",

      brass: "#e8c576",
      brassBright: "#f9e3a8",
      brassDeep: "#8e6426",
      brassSoft: "rgba(232, 197, 118, 0.34)",
      brassFaint: "rgba(232, 197, 118, 0.14)",

      axisPrimary: "rgba(249, 227, 168, 0.88)",
      axisSecondary: "rgba(158, 200, 255, 0.38)",
      puzzleSlotBase: "rgba(218, 212, 236, 0.08)",
      puzzleSlotStroke: "rgba(232, 197, 118, 0.42)",
      puzzleTargetPulse: "rgba(142, 244, 234, 0.82)",

      ivory: "#f7f1e3",
      muted: "#bfb6d4",

      // Kept for bobbin thread wraps and ambient motes
      threads: Object.freeze([
        "#ef6f6c",
        "#f3c669",
        "#4ecdc4",
        "#9b72f2",
        "#6ba3ff",
        "#f78fb3",
      ]),
    }),
  });
})(window);

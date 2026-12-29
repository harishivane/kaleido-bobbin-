/**
 * Kaleido Bobbin — Connection System & Completion Effects (Phase 7)
 *
 * Responsibilities:
 * - Build addressable connection nodes from placed bobbin pins & rose window pane sockets
 * - Validate proposed connections (role compatibility, color/symmetry harmony, duplicates, self-links)
 * - Commit valid silk thread links (with automatic mirror syncing across x = 0)
 * - Prevent incorrect connections with crisp visual rejection feedback
 * - Drive lightweight particle bursts, expanding shock rings, traveling thread beads,
 *   zone completion waves, and full rose-window completion fireworks
 */
(function (global) {
  "use strict";

  const KB = (global.KaleidoBobbin = global.KaleidoBobbin || {});
  const { Config } = KB;

  const NODE_HIT_RADIUS = 13;
  const MAX_LINK_DISTANCE = 420;
  const MAX_PARTICLES = 180;

  function areRolesCompatible(roleA, roleB, isQuatrefoilBridge = false) {
    if (isQuatrefoilBridge || roleA === "bridge" || roleB === "bridge") return true;
    if (roleA === "seam" && (roleB === "seam" || roleB === "lateral")) return true;
    if (roleB === "seam" && (roleA === "seam" || roleA === "lateral")) return true;
    if (roleA === "lateral" && roleB === "lateral") return true;
    if ((roleA === "inner" || roleA === "outer") && (roleB === "inner" || roleB === "outer")) {
      return true;
    }
    return false;
  }

  class ConnectionSystem {
    constructor() {
      this.connections = []; // { id, from, to, colorId, type, mirroredId, phase, createdAt }
      this.linkMode = false; // Toggleable with L key or Link button
      this.activeDrag = null; // { fromNode, currentX, currentY, hoveredNode, evalResult }
      this.lastFeedback = null; // { valid, message, timestamp }
      this.particles = [];
      this.rings = [];
      this.counter = 0;
      this.celebrationTimer = 0;
      this.lastCompletedZones = new Set();
    }

    reset() {
      this.connections.length = 0;
      this.activeDrag = null;
      this.lastFeedback = null;
      this.particles.length = 0;
      this.rings.length = 0;
      this.counter = 0;
      this.celebrationTimer = 0;
      this.lastCompletedZones.clear();
    }

    toggleLinkMode() {
      this.linkMode = !this.linkMode;
      if (!this.linkMode) {
        this.activeDrag = null;
      }
      return this.linkMode;
    }

    cancelDrag() {
      this.activeDrag = null;
    }

    /**
     * Collect live node positions for all placed bobbin pins and rose window sockets.
     */
    getNodes(roseWindow, bobbinSystem, includeSockets = true) {
      const nodes = [];

      if (bobbinSystem) {
        const list = bobbinSystem.placedBobbins;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          const pins = b.getWorldPins(b.x, b.y, b.rotation);
          for (let j = 0; j < pins.length; j++) {
            const p = pins[j];
            nodes.push({
              id: `pin:${b.id}:${p.pinId}`,
              kind: "pin",
              bobbinId: b.id,
              paneId: b.placedPaneId,
              pinId: p.pinId,
              role: p.role,
              colorId: b.colorId,
              shapeId: b.shapeId,
              pairedBobbinId: b.pairedBobbinId,
              x: p.x,
              y: p.y,
            });
          }
        }
      }

      if (includeSockets && roseWindow) {
        for (let i = 0; i < roseWindow.panes.length; i++) {
          const pane = roseWindow.panes[i];
          const pts = pane.connectionPoints || [];
          for (let j = 0; j < pts.length; j++) {
            const pt = pts[j];
            nodes.push({
              id: `sock:${pane.id}:${pt.id}`,
              kind: "socket",
              bobbinId: null,
              paneId: pane.id,
              pinId: pt.id,
              role: pt.role,
              colorId: pane.targetColorId,
              shapeId: pane.shape === "circle" ? "medallion" : pane.shape,
              pairedBobbinId: null,
              x: pt.x,
              y: pt.y,
            });
          }
        }
      }

      return nodes;
    }

    /**
     * Find closest addressable pin (prioritized) or pane socket to world (x, y).
     */
    findNodeAt(worldX, worldY, roseWindow, bobbinSystem, opts = {}) {
      const includeSockets = opts.includeSockets !== false;
      const excludeId = opts.excludeId || null;
      const hitRadius = opts.hitRadius || NODE_HIT_RADIUS;
      const nodes = this.getNodes(roseWindow, bobbinSystem, includeSockets);

      let bestPin = null;
      let bestPinDist = hitRadius;
      let bestSock = null;
      let bestSockDist = hitRadius;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.id === excludeId) continue;
        const d = Math.hypot(worldX - n.x, worldY - n.y);
        if (n.kind === "pin") {
          if (d <= bestPinDist) {
            bestPinDist = d;
            bestPin = n;
          }
        } else if (d <= bestSockDist) {
          bestSockDist = d;
          bestSock = n;
        }
      }

      return bestPin || bestSock;
    }

    /**
     * Determine whether two connection nodes form a valid Kaleido Bobbin link.
     */
    evaluateConnection(fromNode, toNode, roseWindow) {
      if (!fromNode || !toNode) {
        return { valid: false, type: "invalid", reason: "Select two connection points" };
      }

      if (fromNode.id === toNode.id) {
        return { valid: false, type: "invalid", reason: "Cannot link a point to itself" };
      }

      // Same bobbin self-loop prevention
      if (fromNode.kind === "pin" && toNode.kind === "pin" && fromNode.bobbinId === toNode.bobbinId) {
        return { valid: false, type: "invalid", reason: "Cannot link two pins on the same bobbin" };
      }

      // Duplicate edge check (order-independent)
      const dup = this.connections.some(
        (c) =>
          (c.from.id === fromNode.id && c.to.id === toNode.id) ||
          (c.from.id === toNode.id && c.to.id === fromNode.id)
      );
      if (dup) {
        return { valid: false, type: "invalid", reason: "Already connected" };
      }

      // Distance sanity limit
      const dist = Math.hypot(toNode.x - fromNode.x, toNode.y - fromNode.y);
      if (dist > MAX_LINK_DISTANCE) {
        return { valid: false, type: "invalid", reason: "Points are too far apart" };
      }

      // Prevent linking two raw empty pane sockets directly
      if (fromNode.kind === "socket" && toNode.kind === "socket") {
        return { valid: false, type: "invalid", reason: "At least one endpoint must be a bobbin pin" };
      }

      // Role compatibility rule
      const hasQuatrefoil =
        fromNode.shapeId === "quatrefoil" || toNode.shapeId === "quatrefoil";
      if (!areRolesCompatible(fromNode.role, toNode.role, hasQuatrefoil)) {
        return {
          valid: false,
          type: "invalid",
          reason: `Incompatible roles (${fromNode.role} → ${toNode.role})`,
        };
      }

      // Color / symmetry harmony check
      const isMirrorPair =
        fromNode.kind === "pin" &&
        toNode.kind === "pin" &&
        fromNode.pairedBobbinId &&
        fromNode.pairedBobbinId === toNode.bobbinId;

      const colorsMatch = fromNode.colorId === toNode.colorId;
      if (!colorsMatch && !isMirrorPair) {
        const cA = roseWindow ? roseWindow.getColorSpec(fromNode.colorId).name : fromNode.colorId;
        const cB = roseWindow ? roseWindow.getColorSpec(toNode.colorId).name : toNode.colorId;
        return {
          valid: false,
          type: "invalid",
          reason: `Color mismatch (${cA} vs ${cB})`,
        };
      }

      let type = "ring-stitch";
      let reason = "Valid stitch — release to connect";
      if (isMirrorPair) {
        type = "mirror-bridge";
        reason = "Valid mirror bridge across axis";
      } else if (fromNode.kind !== toNode.kind) {
        type = "pane-lock";
        reason = "Valid lock to pane socket";
      }

      return {
        valid: true,
        type,
        reason,
        colorId: fromNode.colorId,
      };
    }

    beginDrag(node, worldX, worldY) {
      if (!node) return null;
      this.activeDrag = {
        fromNode: node,
        currentX: worldX,
        currentY: worldY,
        hoveredNode: null,
        evalResult: null,
      };
      return this.activeDrag;
    }

    updateDrag(worldX, worldY, roseWindow, bobbinSystem) {
      if (!this.activeDrag) return null;
      this.activeDrag.currentX = worldX;
      this.activeDrag.currentY = worldY;

      const hovered = this.findNodeAt(worldX, worldY, roseWindow, bobbinSystem, {
        includeSockets: true,
        excludeId: this.activeDrag.fromNode.id,
        hitRadius: NODE_HIT_RADIUS + 4,
      });
      this.activeDrag.hoveredNode = hovered;
      this.activeDrag.evalResult = hovered
        ? this.evaluateConnection(this.activeDrag.fromNode, hovered, roseWindow)
        : null;
      return this.activeDrag;
    }

    /**
     * Complete a connection attempt — commits valid links with sparkles or blocks invalid ones.
     */
    completeDrag(worldX, worldY, roseWindow, bobbinSystem, time = 0) {
      if (!this.activeDrag) return { attempted: false, valid: false };

      this.updateDrag(worldX, worldY, roseWindow, bobbinSystem);
      const { fromNode, hoveredNode } = this.activeDrag;
      this.activeDrag = null;

      if (!hoveredNode) {
        return { attempted: false, valid: false };
      }

      const result = this.evaluateConnection(fromNode, hoveredNode, roseWindow);
      if (!result.valid) {
        // Rejection visual effect — prevent incorrect connection!
        this._spawnRing(hoveredNode.x, hoveredNode.y, "#ef6f6c", 28, 2.4, 0.48);
        this._spawnSparks(hoveredNode.x, hoveredNode.y, "#ef6f6c", 9, 95);
        this.lastFeedback = {
          valid: false,
          message: `Blocked: ${result.reason}`,
          timestamp: time,
        };
        return { attempted: true, valid: false, reason: result.reason };
      }

      // Commit valid primary connection
      const conn = this._createConnection(fromNode, hoveredNode, result.colorId, result.type, time);
      this.connections.push(conn);

      const colorSpec = roseWindow ? roseWindow.getColorSpec(result.colorId) : { core: "#8ef4ea" };
      this._spawnSparks(fromNode.x, fromNode.y, colorSpec.core, 10, 110);
      this._spawnSparks(hoveredNode.x, hoveredNode.y, colorSpec.core, 12, 120);
      this._spawnRing(hoveredNode.x, hoveredNode.y, "#8ef4ea", 26, 2.2, 0.55);

      // Auto-mirror connection across vertical symmetry axis when Mirror mode is active
      let mirrored = null;
      if (bobbinSystem && bobbinSystem.mirrorEnabled && result.type !== "mirror-bridge") {
        mirrored = this._tryCreateMirroredConnection(fromNode, hoveredNode, roseWindow, bobbinSystem, time, conn);
      }

      this.lastFeedback = {
        valid: true,
        message: mirrored ? `Connected (+mirror): ${result.reason}` : `Connected: ${result.reason}`,
        timestamp: time,
      };
      return {
        attempted: true,
        valid: true,
        connection: conn,
        mirrored,
        type: result.type,
      };
    }

    _createConnection(fromNode, toNode, colorId, type, time) {
      return {
        id: `conn-${++this.counter}`,
        from: { ...fromNode },
        to: { ...toNode },
        colorId,
        type,
        mirroredId: null,
        phase: (this.counter * 0.7) % (Math.PI * 2),
        createdAt: time,
      };
    }

    _tryCreateMirroredConnection(fromNode, toNode, roseWindow, bobbinSystem, time, primaryConn) {
      const nodes = this.getNodes(roseWindow, bobbinSystem, true);
      const findMirror = (node) => {
        const mx = -node.x;
        const my = node.y;
        let best = null;
        let bestD = 18;
        for (let i = 0; i < nodes.length; i++) {
          const cand = nodes[i];
          if (cand.id === node.id || cand.kind !== node.kind) continue;
          const d = Math.hypot(cand.x - mx, cand.y - my);
          if (d <= bestD) {
            bestD = d;
            best = cand;
          }
        }
        return best;
      };

      const mFrom = findMirror(fromNode);
      const mTo = findMirror(toNode);
      if (!mFrom || !mTo) return null;

      const evalRes = this.evaluateConnection(mFrom, mTo, roseWindow);
      if (!evalRes.valid) return null;

      const twin = this._createConnection(mFrom, mTo, evalRes.colorId, evalRes.type, time);
      primaryConn.mirroredId = twin.id;
      twin.mirroredId = primaryConn.id;
      this.connections.push(twin);
      this._spawnSparks(mTo.x, mTo.y, "#8ef4ea", 8, 95);
      return twin;
    }

    /**
     * Keep live connection endpoints synced with moving/rotating bobbins, and prune deleted ones.
     */
    syncWithWorld(roseWindow, bobbinSystem) {
      if (!this.connections.length) return;
      const nodes = this.getNodes(roseWindow, bobbinSystem, true);
      const nodeMap = new Map(nodes.map((n) => [n.id, n]));

      for (let i = this.connections.length - 1; i >= 0; i--) {
        const c = this.connections[i];
        const liveFrom = nodeMap.get(c.from.id);
        const liveTo = nodeMap.get(c.to.id);
        if (!liveFrom || !liveTo) {
          this.connections.splice(i, 1);
          continue;
        }
        c.from.x = liveFrom.x;
        c.from.y = liveFrom.y;
        c.to.x = liveTo.x;
        c.to.y = liveTo.y;
      }
    }

    /**
     * Check newly completed zones from SymmetryValidator and trigger celebratory wave effects.
     */
    checkZoneCelebrations(validationReport, roseWindow) {
      if (!validationReport || !roseWindow) return;
      const rw = Config.roseWindow;
      const ringRadii = {
        inner: (rw.innerInner + rw.innerOuter) / 2,
        lancet: (rw.lancetInner + rw.lancetOuter) / 2,
        medallion: (rw.crownInner + rw.crownOuter) / 2,
        crown: (rw.crownInner + rw.crownOuter) / 2,
      };

      const currentSet = new Set(validationReport.completedZones || []);
      currentSet.forEach((zoneId) => {
        if (!this.lastCompletedZones.has(zoneId)) {
          const meta = roseWindow.getZoneMeta(zoneId);
          const color = meta ? meta.accent : "#f9e3a8";
          const r = ringRadii[zoneId] || 150;
          this._spawnRing(0, 0, color, r + 48, 4.5, 0.95);
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            this._spawnSparks(Math.cos(a) * r, Math.sin(a) * r, color, 2, 72);
          }
        }
      });
      this.lastCompletedZones = currentSet;
    }

    /**
     * Trigger initial burst when full rose window symmetry is completed.
     */
    triggerVictoryBurst() {
      const colors = Config.stainedGlass.map((c) => c.core);
      this._spawnRing(0, 0, "#f9e3a8", 320, 5.5, 1.35);
      this._spawnRing(0, 0, "#8ef4ea", 260, 4.0, 1.05);
      for (let i = 0; i < 42; i++) {
        const a = (i / 42) * Math.PI * 2;
        const speed = 90 + (i % 5) * 42;
        this._pushParticle({
          x: Math.cos(a) * 40,
          y: Math.sin(a) * 40,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          size: 2.5 + (i % 3) * 1.4,
          life: 1.4 + (i % 4) * 0.25,
          maxLife: 2.0,
          color: colors[i % colors.length],
          drag: 0.96,
        });
      }
      this.celebrationTimer = 0;
    }

    _spawnRing(x, y, color, maxRadius, lineWidth, duration) {
      this.rings.push({
        x,
        y,
        color,
        radius: 6,
        maxRadius,
        lineWidth,
        life: duration,
        maxLife: duration,
      });
    }

    _spawnSparks(x, y, color, count, speed) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const spd = speed * (0.45 + Math.random() * 0.75);
        const maxLife = 0.42 + Math.random() * 0.34;
        this._pushParticle({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 1.8 + Math.random() * 2.2,
          life: maxLife,
          maxLife,
          color,
          drag: 0.92,
        });
      }
    }

    _pushParticle(p) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      this.particles.push(p);
    }

    update(dt, isVictory = false) {
      // Update shock/ripple rings
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= dt;
        if (r.life <= 0) {
          this.rings.splice(i, 1);
          continue;
        }
        const progress = 1 - r.life / r.maxLife;
        r.radius = 6 + (r.maxRadius - 6) * (1 - Math.pow(1 - progress, 2.4));
      }

      // Update spark particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= p.drag;
        p.vy *= p.drag;
      }

      // Ambient drifting stained-glass shimmer petals during victory showcase
      if (isVictory) {
        this.celebrationTimer += dt;
        if (this.celebrationTimer >= 0.14) {
          this.celebrationTimer = 0;
          const colors = Config.stainedGlass;
          const c = colors[Math.floor(Math.random() * colors.length)];
          const a = Math.random() * Math.PI * 2;
          const spawnR = 52 + Math.random() * 220;
          const maxLife = 1.6 + Math.random() * 0.9;
          this._pushParticle({
            x: Math.cos(a) * spawnR,
            y: Math.sin(a) * spawnR,
            vx: Math.cos(a) * (18 + Math.random() * 24),
            vy: Math.sin(a) * (18 + Math.random() * 24),
            size: 2.0 + Math.random() * 2.4,
            life: maxLife,
            maxLife,
            color: c.core,
            drag: 0.985,
          });
        }
      }
    }

    getScoreBonus() {
      return this.connections.length * 50;
    }

    /**
     * Compute connected puzzle components across all active connections.
     */
    getConnectedComponents() {
      const adj = new Map();
      for (let i = 0; i < this.connections.length; i++) {
        const c = this.connections[i];
        const a = c.from.bobbinId || c.from.paneId;
        const b = c.to.bobbinId || c.to.paneId;
        if (!a || !b) continue;
        if (!adj.has(a)) adj.set(a, new Set());
        if (!adj.has(b)) adj.set(b, new Set());
        adj.get(a).add(b);
        adj.get(b).add(a);
      }

      const visited = new Set();
      let componentCount = 0;
      let largestChain = 0;

      adj.forEach((_, start) => {
        if (visited.has(start)) return;
        componentCount++;
        let size = 0;
        const queue = [start];
        visited.add(start);
        while (queue.length > 0) {
          const cur = queue.shift();
          size++;
          const neighbors = adj.get(cur);
          if (neighbors) {
            neighbors.forEach((n) => {
              if (!visited.has(n)) {
                visited.add(n);
                queue.push(n);
              }
            });
          }
        }
        if (size > largestChain) largestChain = size;
      });

      return { componentCount, largestChain };
    }

    getSummary() {
      const graph = this.getConnectedComponents();
      return {
        count: this.connections.length,
        linkMode: this.linkMode,
        dragging: Boolean(this.activeDrag),
        lastFeedback: this.lastFeedback,
        particles: this.particles.length,
        components: graph.componentCount,
        largestChain: graph.largestChain,
      };
    }
  }

  KB.ConnectionSystem = ConnectionSystem;
})(window);

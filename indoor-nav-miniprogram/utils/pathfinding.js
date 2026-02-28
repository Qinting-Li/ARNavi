/**
 * A* Pathfinding Algorithm for Indoor Navigation
 */

function planPath(startX, startY, endX, endY, grid, walkableSet) {
  const res = grid.resolution;
  const ox = grid.origin[0], oy = grid.origin[1];

  const startGx = Math.floor((startX - ox) / res);
  const startGy = Math.floor((startY - oy) / res);
  const endGx = Math.floor((endX - ox) / res);
  const endGy = Math.floor((endY - oy) / res);

  const findNearest = (gx, gy) => {
    if (walkableSet.has(gx + ',' + gy)) return [gx, gy];
    let best = null, bestDist = Infinity;
    for (const [wx, wy] of grid.walkable) {
      const d = Math.hypot(wx - gx, wy - gy);
      if (d < bestDist) { bestDist = d; best = [wx, wy]; }
    }
    return best;
  };

  const start = findNearest(startGx, startGy);
  const end = findNearest(endGx, endGy);
  if (!start || !end) return { path: [], turns: [] };

  const key = (x, y) => x + ',' + y;
  const heuristic = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

  const openSet = new Map();
  const closedSet = new Set();
  const gScore = new Map();
  const fScore = new Map();
  const cameFrom = new Map();

  const sk = key(start[0], start[1]);
  gScore.set(sk, 0);
  fScore.set(sk, heuristic(start[0], start[1], end[0], end[1]));
  openSet.set(sk, start);

  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];

  let iterations = 0;
  const maxIterations = 10000;

  while (openSet.size > 0 && iterations++ < maxIterations) {
    let bestKey = null, bestF = Infinity;
    for (const [k] of openSet) {
      const f = fScore.get(k) || Infinity;
      if (f < bestF) { bestF = f; bestKey = k; }
    }

    const current = openSet.get(bestKey);
    openSet.delete(bestKey);

    if (current[0] === end[0] && current[1] === end[1]) {
      const path = [];
      let ck = key(current[0], current[1]);
      while (ck) {
        const parts = ck.split(',');
        const cx = parseInt(parts[0]), cy = parseInt(parts[1]);
        path.unshift({
          x: ox + cx * res + res / 2,
          y: oy + cy * res + res / 2
        });
        ck = cameFrom.get(ck);
      }
      const smoothed = smoothPath(path);
      const turns = findTurnPoints(smoothed);
      return { path: smoothed, turns: turns };
    }

    closedSet.add(bestKey);

    for (const [dx, dy] of dirs) {
      const nx = current[0] + dx;
      const ny = current[1] + dy;
      const nk = key(nx, ny);
      if (closedSet.has(nk)) continue;
      if (!walkableSet.has(nk)) continue;

      const moveCost = Math.hypot(dx, dy);
      const tentG = (gScore.get(bestKey) || 0) + moveCost;

      if (tentG < (gScore.get(nk) || Infinity)) {
        cameFrom.set(nk, bestKey);
        gScore.set(nk, tentG);
        fScore.set(nk, tentG + heuristic(nx, ny, end[0], end[1]));
        if (!openSet.has(nk)) openSet.set(nk, [nx, ny]);
      }
    }
  }

  // Fallback: direct line
  return {
    path: [
      { x: startX, y: startY },
      { x: endX, y: endY }
    ],
    turns: []
  };
}

function smoothPath(path) {
  if (path.length < 3) return path;
  const smoothed = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const prev = path[i - 1], curr = path[i], next = path[i + 1];
    smoothed.push({
      x: curr.x * 0.5 + prev.x * 0.25 + next.x * 0.25,
      y: curr.y * 0.5 + prev.y * 0.25 + next.y * 0.25
    });
  }
  smoothed.push(path[path.length - 1]);
  return smoothed;
}

function findTurnPoints(path) {
  const turns = [];
  if (path.length < 3) return turns;

  for (let i = 1; i < path.length - 1; i++) {
    const prev = path[i - 1], curr = path[i], next = path[i + 1];
    const a1 = Math.atan2(curr.y - prev.y, curr.x - prev.x);
    const a2 = Math.atan2(next.y - curr.y, next.x - curr.x);
    let diff = a2 - a1;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;

    if (Math.abs(diff) > 0.5) {
      let label = '直行', icon = '↑';
      if (diff > 0.3) { label = '左转'; icon = '←'; }
      else if (diff < -0.3) { label = '右转'; icon = '→'; }
      turns.push({ x: curr.x, y: curr.y, angle: diff, label, icon, pathIndex: i });
    }
  }

  // Deduplicate close points
  const filtered = [];
  for (const tp of turns) {
    if (filtered.length === 0) {
      filtered.push(tp);
    } else {
      const last = filtered[filtered.length - 1];
      if (Math.hypot(tp.x - last.x, tp.y - last.y) > 2) {
        filtered.push(tp);
      }
    }
  }
  return filtered;
}

function getPathDistance(path) {
  let d = 0;
  for (let i = 1; i < path.length; i++) {
    d += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  }
  return d;
}

module.exports = { planPath, smoothPath, findTurnPoints, getPathDistance };

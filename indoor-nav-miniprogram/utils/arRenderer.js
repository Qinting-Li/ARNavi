/**
 * AR Renderer - Projects 3D navigation elements onto 2D camera overlay canvas.
 * Uses perspective projection to simulate AR rendering.
 */

const CAMERA_HEIGHT = 1.6;  // Phone camera height (meters)
const FOV = 65;             // Camera field of view (degrees)
const RENDER_DIST = 25;     // Max render distance (meters)

// Colors
const COLORS = {
  pathCore: '#00FFD4',
  pathGlow: 'rgba(0, 255, 212, 0.25)',
  pathOuter: 'rgba(0, 212, 255, 0.08)',
  arrow: '#00D4FF',
  arrowGlow: 'rgba(0, 212, 255, 0.4)',
  turnMarker: '#FCD34D',
  turnGlow: 'rgba(252, 211, 77, 0.3)',
  danger: '#EF4444',
  dangerGlow: 'rgba(239, 68, 68, 0.2)',
  dest: '#A855F7',
  destGlow: 'rgba(168, 85, 247, 0.3)',
  ground: 'rgba(0, 212, 255, 0.03)',
};

/**
 * Project a 3D world point to 2D screen coordinates.
 * @param {number} wx - World X
 * @param {number} wy - World Y  
 * @param {number} wz - World Z (height, 0 = floor)
 * @param {object} user - { x, y, heading }
 * @param {number} sw - Screen width
 * @param {number} sh - Screen height
 * @returns {object|null} { x, y, depth, scale } or null if behind camera
 */
function project(wx, wy, wz, user, sw, sh) {
  const dx = wx - user.x;
  const dy = wy - user.y;
  const dz = wz - CAMERA_HEIGHT;

  // Rotate by heading (heading = 0 means facing +Y direction)
  const cosH = Math.cos(-user.heading);
  const sinH = Math.sin(-user.heading);
  const rx = dx * cosH - dy * sinH;   // right
  const ry = dz;                        // up
  const rz = dx * sinH + dy * cosH;   // forward

  // Behind camera
  if (rz < 0.3) return null;
  // Too far
  if (rz > RENDER_DIST) return null;

  const fovRad = FOV * Math.PI / 180;
  const f = 1 / Math.tan(fovRad / 2);
  const aspect = sw / sh;

  const sx = (rx * f / (rz * aspect) + 1) * sw / 2;
  const sy = (-ry * f / rz + 1) * sh / 2;
  const scale = f / rz;

  return { x: sx, y: sy, depth: rz, scale: Math.min(scale, 3) };
}

/**
 * Render the full AR navigation overlay.
 */
function renderAROverlay(ctx, sw, sh, user, path, turns, dangers, destination, time) {
  ctx.clearRect(0, 0, sw, sh);

  if (!path || path.length < 2) return;

  // Render ground grid for spatial reference
  renderGroundGrid(ctx, sw, sh, user, time);

  // Render path (back to front for proper layering)
  renderPath(ctx, sw, sh, user, path, time);

  // Render direction arrows
  renderArrows(ctx, sw, sh, user, path, time);

  // Render turn markers
  if (turns && turns.length > 0) {
    renderTurnMarkers(ctx, sw, sh, user, turns, time);
  }

  // Render danger zones
  if (dangers && dangers.length > 0) {
    renderDangerZones(ctx, sw, sh, user, dangers, time);
  }

  // Render destination
  if (destination) {
    renderDestination(ctx, sw, sh, user, destination, time);
  }

  // Render distance ribbon at bottom
  renderDistanceRibbon(ctx, sw, sh, user, path, destination);
}

function renderGroundGrid(ctx, sw, sh, user, time) {
  const gridSize = 2;
  const range = 12;
  ctx.strokeStyle = 'rgba(0, 212, 255, 0.06)';
  ctx.lineWidth = 1;

  const baseX = Math.floor(user.x / gridSize) * gridSize;
  const baseY = Math.floor(user.y / gridSize) * gridSize;

  for (let gx = -range; gx <= range; gx += gridSize) {
    for (let gy = -range; gy <= range; gy += gridSize) {
      const wx = baseX + gx;
      const wy = baseY + gy;
      const corners = [
        project(wx, wy, 0, user, sw, sh),
        project(wx + gridSize, wy, 0, user, sw, sh),
        project(wx + gridSize, wy + gridSize, 0, user, sw, sh),
        project(wx, wy + gridSize, 0, user, sw, sh),
      ];
      if (corners.some(c => c === null)) continue;
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
      ctx.closePath();
      ctx.stroke();
    }
  }
}

function renderPath(ctx, sw, sh, user, path, time) {
  // Collect visible path segments with screen coords
  const screenPts = [];
  for (let i = 0; i < path.length; i++) {
    const p = project(path[i].x, path[i].y, 0, user, sw, sh);
    screenPts.push(p);
  }

  // Draw path layers: outer glow → inner glow → core
  const layers = [
    { color: COLORS.pathOuter, width: 40, alpha: 1 },
    { color: COLORS.pathGlow, width: 16, alpha: 1 },
    { color: COLORS.pathCore, width: 4, alpha: 0.9 },
  ];

  for (const layer of layers) {
    ctx.strokeStyle = layer.color;
    ctx.lineWidth = layer.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = layer.alpha;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < screenPts.length; i++) {
      const p = screenPts[i];
      if (!p) { started = false; continue; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; }
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Animated pulse along path
  const pulsePos = ((time * 0.3) % 1);
  const pulseIdx = Math.floor(pulsePos * (path.length - 1));
  if (pulseIdx < path.length && screenPts[pulseIdx]) {
    const pp = screenPts[pulseIdx];
    const pulseR = 15 * (pp.scale || 1);
    const grad = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, pulseR);
    grad.addColorStop(0, 'rgba(0, 255, 212, 0.8)');
    grad.addColorStop(0.5, 'rgba(0, 255, 212, 0.3)');
    grad.addColorStop(1, 'rgba(0, 255, 212, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, pulseR, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderArrows(ctx, sw, sh, user, path, time) {
  const step = Math.max(3, Math.floor(path.length / 12));
  const animOffset = (time * 2) % step;

  for (let i = Math.floor(animOffset); i < path.length - 1; i += step) {
    const p1 = path[i];
    const p2 = path[Math.min(i + 1, path.length - 1)];
    const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    const sp = project(mid.x, mid.y, 0.05, user, sw, sh);
    if (!sp) continue;

    const dir = Math.atan2(p2.y - p1.y, p2.x - p1.x) - user.heading;
    const size = Math.max(8, 18 * sp.scale);

    // Glow
    ctx.fillStyle = COLORS.arrowGlow;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, size * 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Arrow
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(-dir + Math.PI / 2);
    ctx.fillStyle = COLORS.arrow;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(-size * 0.6, size * 0.4);
    ctx.lineTo(0, size * 0.1);
    ctx.lineTo(size * 0.6, size * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

function renderTurnMarkers(ctx, sw, sh, user, turns, time) {
  for (const tp of turns) {
    const dist = Math.hypot(tp.x - user.x, tp.y - user.y);
    if (dist > RENDER_DIST) continue;

    // Marker at turn point (floating above floor)
    const sp = project(tp.x, tp.y, 1.8, user, sw, sh);
    if (!sp) continue;

    const size = Math.max(30, 60 * sp.scale);
    const pulse = 1 + Math.sin(time * 4) * 0.1;

    // Glow
    const grad = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, size * 1.5 * pulse);
    grad.addColorStop(0, COLORS.turnGlow);
    grad.addColorStop(1, 'rgba(252, 211, 77, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, size * 1.5 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Card background
    const cardW = size * 3;
    const cardH = size * 1.8;
    ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
    roundRect(ctx, sp.x - cardW / 2, sp.y - cardH / 2, cardW, cardH, 12);
    ctx.fill();

    // Card border
    ctx.strokeStyle = COLORS.turnMarker;
    ctx.lineWidth = 2;
    roundRect(ctx, sp.x - cardW / 2, sp.y - cardH / 2, cardW, cardH, 12);
    ctx.stroke();

    // Icon
    ctx.fillStyle = COLORS.turnMarker;
    ctx.font = `bold ${Math.max(16, size * 0.8)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tp.icon, sp.x, sp.y - size * 0.25);

    // Label
    ctx.fillStyle = '#F1F5F9';
    ctx.font = `${Math.max(10, size * 0.4)}px sans-serif`;
    ctx.fillText(tp.label, sp.x, sp.y + size * 0.35);

    // Distance text
    if (dist < 15) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = `${Math.max(8, size * 0.3)}px sans-serif`;
      ctx.fillText(dist.toFixed(0) + 'm', sp.x, sp.y + size * 0.65);
    }

    // Vertical connecting line to floor
    const floorPt = project(tp.x, tp.y, 0, user, sw, sh);
    if (floorPt) {
      ctx.strokeStyle = 'rgba(252, 211, 77, 0.3)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y + cardH / 2);
      ctx.lineTo(floorPt.x, floorPt.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function renderDangerZones(ctx, sw, sh, user, dangers, time) {
  for (const dz of dangers) {
    const dist = Math.hypot(dz.x - user.x, dz.y - user.y);
    if (dist > dz.radius + 8) continue;

    // Floor danger ring
    const numPoints = 24;
    const ringPts = [];
    for (let i = 0; i <= numPoints; i++) {
      const a = (i / numPoints) * Math.PI * 2;
      const px = dz.x + Math.cos(a) * dz.radius;
      const py = dz.y + Math.sin(a) * dz.radius;
      ringPts.push(project(px, py, 0, user, sw, sh));
    }

    // Draw ring
    const pulse = 0.5 + Math.sin(time * 5) * 0.3;
    ctx.strokeStyle = `rgba(239, 68, 68, ${pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    let started = false;
    for (const p of ringPts) {
      if (!p) { started = false; continue; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; }
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    // Warning icon above danger zone
    if (dist < dz.radius + 5) {
      const sp = project(dz.x, dz.y, 2.2, user, sw, sh);
      if (sp) {
        const s = Math.max(20, 40 * sp.scale);

        // Flash background
        const flashAlpha = 0.6 + Math.sin(time * 6) * 0.3;
        ctx.fillStyle = `rgba(239, 68, 68, ${flashAlpha * 0.3})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, s * 1.5, 0, Math.PI * 2);
        ctx.fill();

        // Warning triangle
        ctx.fillStyle = `rgba(239, 68, 68, ${flashAlpha})`;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y - s);
        ctx.lineTo(sp.x - s * 0.87, sp.y + s * 0.5);
        ctx.lineTo(sp.x + s * 0.87, sp.y + s * 0.5);
        ctx.closePath();
        ctx.fill();

        // Exclamation mark
        ctx.fillStyle = '#FFF';
        ctx.font = `bold ${Math.max(12, s * 0.8)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', sp.x, sp.y + 2);

        // Label
        ctx.fillStyle = '#EF4444';
        ctx.font = `bold ${Math.max(10, s * 0.45)}px sans-serif`;
        ctx.fillText(dz.label || '注意安全', sp.x, sp.y + s + 14);
      }
    }
  }
}

function renderDestination(ctx, sw, sh, user, dest, time) {
  const dist = Math.hypot(dest.x - user.x, dest.y - user.y);
  if (dist > RENDER_DIST + 10) return;

  // Destination beacon on floor
  const floorPt = project(dest.x, dest.y, 0, user, sw, sh);
  if (floorPt) {
    // Expanding rings
    for (let r = 0; r < 3; r++) {
      const ringPhase = ((time * 1.5 + r * 0.33) % 1);
      const ringR = 30 * ringPhase * (floorPt.scale || 1);
      const alpha = 0.5 * (1 - ringPhase);
      ctx.strokeStyle = `rgba(168, 85, 247, ${alpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(floorPt.x, floorPt.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Floating marker
  const floatH = 2.5 + Math.sin(time * 2) * 0.3;
  const sp = project(dest.x, dest.y, floatH, user, sw, sh);
  if (!sp) return;

  const size = Math.max(24, 50 * sp.scale);
  const pulse = 1 + Math.sin(time * 3) * 0.08;

  // Glow halo
  const grad = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, size * 2 * pulse);
  grad.addColorStop(0, COLORS.destGlow);
  grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(sp.x, sp.y, size * 2 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Diamond shape
  ctx.fillStyle = COLORS.dest;
  ctx.globalAlpha = 0.9;
  ctx.save();
  ctx.translate(sp.x, sp.y);
  ctx.rotate(time * 0.5);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.6, 0);
  ctx.lineTo(0, size);
  ctx.lineTo(-size * 0.6, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;

  // Inner diamond (white)
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.save();
  ctx.translate(sp.x, sp.y);
  ctx.rotate(time * 0.5);
  ctx.beginPath();
  const inner = size * 0.35;
  ctx.moveTo(0, -inner);
  ctx.lineTo(inner * 0.6, 0);
  ctx.lineTo(0, inner);
  ctx.lineTo(-inner * 0.6, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Vertical beam to floor
  if (floorPt) {
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.25)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(sp.x, sp.y + size);
    ctx.lineTo(floorPt.x, floorPt.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Distance label
  ctx.fillStyle = '#A855F7';
  ctx.font = `bold ${Math.max(12, size * 0.45)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(dest.name || '目的地', sp.x, sp.y - size - 10);
  ctx.fillStyle = '#E2E8F0';
  ctx.font = `${Math.max(10, size * 0.35)}px sans-serif`;
  ctx.fillText(dist.toFixed(0) + 'm', sp.x, sp.y - size + 6);

  // Arrived overlay
  if (dist < 2) {
    ctx.fillStyle = 'rgba(168, 85, 247, 0.15)';
    ctx.fillRect(0, 0, sw, sh);
    ctx.fillStyle = '#A855F7';
    ctx.font = `bold ${sw * 0.08}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('已到达目的地!', sw / 2, sh * 0.4);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = `${sw * 0.04}px sans-serif`;
    ctx.fillText(dest.name || '', sw / 2, sh * 0.4 + sw * 0.06);
  }
}

function renderDistanceRibbon(ctx, sw, sh, user, path, dest) {
  if (!dest) return;
  const dist = Math.hypot(dest.x - user.x, dest.y - user.y);
  const eta = Math.ceil(dist / 1.2);

  // Bottom ribbon background
  const ribbonH = 80;
  const grad = ctx.createLinearGradient(0, sh - ribbonH, 0, sh);
  grad.addColorStop(0, 'rgba(10, 22, 40, 0)');
  grad.addColorStop(0.3, 'rgba(10, 22, 40, 0.85)');
  grad.addColorStop(1, 'rgba(10, 22, 40, 0.95)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, sh - ribbonH, sw, ribbonH);

  // Distance
  ctx.fillStyle = '#00D4FF';
  ctx.font = `bold ${sw * 0.05}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(dist.toFixed(0) + 'm', 20, sh - ribbonH + 45);

  // ETA
  ctx.fillStyle = '#94A3B8';
  ctx.font = `${sw * 0.032}px sans-serif`;
  ctx.fillText('预计 ' + eta + ' 秒', 20, sh - ribbonH + 68);

  // Destination name
  ctx.fillStyle = '#E2E8F0';
  ctx.font = `bold ${sw * 0.038}px sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText(dest.name || '目的地', sw - 20, sh - ribbonH + 50);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

module.exports = {
  renderAROverlay,
  project,
  COLORS,
  CAMERA_HEIGHT,
  RENDER_DIST,
};

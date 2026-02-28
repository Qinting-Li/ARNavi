const app = getApp();
const { planPath, getPathDistance } = require('../../utils/pathfinding');

Page({
  data: {
    statusBarHeight: 44,
    pois: [],
    selectedPoi: -1,
    destination: null,
    isNavigating: false,
    speed: 3,
    speedLabel: '3x',
    routeDistance: 0,
    routeDistStr: '--',
    routeTimeStr: '--',
    turnCount: 0,
    posX: '0.00',
    posY: '0.00',
  },

  // Internal state (not in data for perf)
  _canvas: null,
  _ctx: null,
  _canvasW: 0,
  _canvasH: 0,
  _transform: { offsetX: 0, offsetY: 0, scale: 1 },
  _touchStart: null,
  _touchDist: 0,
  _isDragging: false,
  _animTimer: null,
  _currentPoseIndex: 0,
  _plannedPath: [],
  _turnPoints: [],
  _lastTime: 0,

  onLoad() {
    const sysInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    this.setData({ statusBarHeight: sysInfo.statusBarHeight || 44 });

    if (app.globalData.pois) {
      this.setData({ pois: app.globalData.pois });
    }
  },

  onReady() {
    this.initCanvas();
  },

  onShow() {
    // If destination was set from index page
    if (app.globalData.destination && !this.data.destination) {
      this.setData({ destination: app.globalData.destination });
      this.doPlanPath();
    }
    this.startAnimation();
  },

  onHide() {
    this.stopAnimation();
  },

  onUnload() {
    this.stopAnimation();
  },

  initCanvas() {
    const query = this.createSelectorQuery();
    query.select('#mapCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res[0]) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : wx.getSystemInfoSync().pixelRatio;

        canvas.width = res[0].width * dpr;
        canvas.height = res[0].height * dpr;
        ctx.scale(dpr, dpr);

        this._canvas = canvas;
        this._ctx = ctx;
        this._canvasW = res[0].width;
        this._canvasH = res[0].height;

        // Center map on trajectory bounds
        this.centerMap();
        this.startAnimation();
      });
  },

  centerMap() {
    const nav = app.globalData.navigation;
    if (!nav) return;
    const b = nav.bounds;
    const mapW = b.x_max - b.x_min;
    const mapH = b.y_max - b.y_min;
    const scale = Math.min(this._canvasW / (mapW + 8), this._canvasH / (mapH + 8)) * 0.85;
    this._transform = {
      offsetX: this._canvasW / 2 - ((b.x_min + b.x_max) / 2) * scale,
      offsetY: this._canvasH / 2 + ((b.y_min + b.y_max) / 2) * scale,
      scale: scale
    };
  },

  worldToScreen(wx, wy) {
    const t = this._transform;
    return {
      x: wx * t.scale + t.offsetX,
      y: -wy * t.scale + t.offsetY
    };
  },

  screenToWorld(sx, sy) {
    const t = this._transform;
    return {
      x: (sx - t.offsetX) / t.scale,
      y: -(sy - t.offsetY) / t.scale
    };
  },

  // --- Touch handlers ---
  onTouchStart(e) {
    if (e.touches.length === 1) {
      this._touchStart = {
        x: e.touches[0].x, y: e.touches[0].y,
        ox: this._transform.offsetX, oy: this._transform.offsetY
      };
      this._isDragging = false;
    } else if (e.touches.length === 2) {
      this._touchDist = Math.hypot(
        e.touches[1].x - e.touches[0].x,
        e.touches[1].y - e.touches[0].y
      );
    }
  },

  onTouchMove(e) {
    if (e.touches.length === 1 && this._touchStart) {
      const dx = e.touches[0].x - this._touchStart.x;
      const dy = e.touches[0].y - this._touchStart.y;
      if (Math.hypot(dx, dy) > 3) this._isDragging = true;
      this._transform.offsetX = this._touchStart.ox + dx;
      this._transform.offsetY = this._touchStart.oy + dy;
    } else if (e.touches.length === 2) {
      const newDist = Math.hypot(
        e.touches[1].x - e.touches[0].x,
        e.touches[1].y - e.touches[0].y
      );
      if (this._touchDist > 0) {
        const zoomFactor = newDist / this._touchDist;
        const cx = (e.touches[0].x + e.touches[1].x) / 2;
        const cy = (e.touches[0].y + e.touches[1].y) / 2;
        this._transform.offsetX = cx - (cx - this._transform.offsetX) * zoomFactor;
        this._transform.offsetY = cy - (cy - this._transform.offsetY) * zoomFactor;
        this._transform.scale *= zoomFactor;
      }
      this._touchDist = newDist;
    }
  },

  onTouchEnd() {
    this._touchStart = null;
    this._touchDist = 0;
  },

  onTap(e) {
    if (this._isDragging) return;
    const w = this.screenToWorld(e.detail.x, e.detail.y);
    const nav = app.globalData.navigation;
    if (!nav) return;

    const grid = nav.grid;
    const gx = Math.floor((w.x - grid.origin[0]) / grid.resolution);
    const gy = Math.floor((w.y - grid.origin[1]) / grid.resolution);
    if (!app.globalData.walkableSet.has(gx + ',' + gy)) {
      wx.showToast({ title: '该位置不可达', icon: 'none', duration: 1000 });
      return;
    }

    app.globalData.destination = { x: w.x, y: w.y, name: '自定义目标' };
    this.setData({ destination: app.globalData.destination, selectedPoi: -1 });
    wx.vibrateShort({ type: 'light' });
    this.doPlanPath();
  },

  // --- Path Planning ---
  doPlanPath() {
    const g = app.globalData;
    const dest = g.destination;
    if (!dest || !g.navigation) return;

    const userPos = g.userPos;
    const result = planPath(userPos.x, userPos.y, dest.x, dest.y, g.navigation.grid, g.walkableSet);

    this._plannedPath = result.path;
    this._turnPoints = result.turns;
    g.plannedPath = result.path;
    g.turnPoints = result.turns;

    const dist = getPathDistance(result.path);
    this.setData({
      routeDistance: dist,
      routeDistStr: dist.toFixed(1) + 'm',
      routeTimeStr: Math.ceil(dist / 1.2) + 's',
      turnCount: result.turns.length,
    });
  },

  // --- POI Selection ---
  selectPoi(e) {
    const idx = e.currentTarget.dataset.index;
    const poi = this.data.pois[idx];
    if (!poi) return;

    app.globalData.destination = { x: poi.x, y: poi.y, name: poi.name };
    this.setData({ destination: app.globalData.destination, selectedPoi: idx });
    wx.vibrateShort({ type: 'light' });
    this.doPlanPath();
  },

  // --- Navigation Controls ---
  toggleNav() {
    const nav = !this.data.isNavigating;
    this.setData({ isNavigating: nav });
    app.globalData.isNavigating = nav;
    if (nav && this._plannedPath.length === 0 && app.globalData.destination) {
      this.doPlanPath();
    }
  },

  resetNav() {
    this._currentPoseIndex = 0;
    this._plannedPath = [];
    this._turnPoints = [];
    app.globalData.destination = null;
    app.globalData.plannedPath = [];
    app.globalData.isNavigating = false;
    if (app.globalData.trajectory && app.globalData.trajectory.length > 0) {
      const t = app.globalData.trajectory[0];
      app.globalData.userPos = { x: t.x, y: t.y, z: t.z || 0 };
    }
    this.setData({
      isNavigating: false,
      destination: null,
      selectedPoi: -1,
      routeDistance: 0,
      routeDistStr: '--',
      routeTimeStr: '--',
      turnCount: 0,
    });
  },

  onSpeedChange(e) {
    const v = e.detail.value;
    this.setData({ speed: v, speedLabel: v + 'x' });
  },

  goBack() { wx.navigateBack(); },
  goToAR() { wx.navigateTo({ url: '/pages/ar/ar' }); },

  // --- Animation Loop ---
  startAnimation() {
    this._lastTime = Date.now();
    const loop = () => {
      this._animTimer = this._canvas
        ? this._canvas.requestAnimationFrame(loop)
        : setTimeout(loop, 16);
      this.updateAndDraw();
    };
    loop();
  },

  stopAnimation() {
    if (this._animTimer && this._canvas) {
      this._canvas.cancelAnimationFrame(this._animTimer);
    }
    this._animTimer = null;
  },

  updateAndDraw() {
    const now = Date.now();
    const dt = Math.min((now - this._lastTime) / 1000, 0.1);
    this._lastTime = now;

    const g = app.globalData;

    // Simulation movement
    if (this.data.isNavigating && g.trajectory && g.trajectory.length > 0) {
      this._currentPoseIndex += this.data.speed * dt * 5;
      if (this._currentPoseIndex >= g.trajectory.length) {
        this._currentPoseIndex = g.trajectory.length - 1;
      }
      const ci = Math.floor(this._currentPoseIndex);
      const pose = g.trajectory[ci];
      if (pose) {
        g.userPos = { x: pose.x, y: pose.y, z: pose.z || 0 };
      }
    }

    // Update position text (throttled)
    if (Math.floor(now / 300) !== Math.floor((now - dt * 1000) / 300)) {
      this.setData({
        posX: g.userPos.x.toFixed(2),
        posY: g.userPos.y.toFixed(2),
      });
    }

    this.drawMap();
  },

  drawMap() {
    const ctx = this._ctx;
    if (!ctx) return;
    const cw = this._canvasW, ch = this._canvasH;
    const g = app.globalData;
    const nav = g.navigation;
    if (!nav) return;

    // Clear
    ctx.fillStyle = '#0A1628';
    ctx.fillRect(0, 0, cw, ch);

    const grid = nav.grid;
    const res = grid.resolution;
    const scale = this._transform.scale;

    // Draw walkable area
    ctx.fillStyle = 'rgba(30, 58, 95, 0.5)';
    const cellSize = res * scale;
    for (const [gx, gy] of grid.walkable) {
      const wx = grid.origin[0] + gx * res;
      const wy = grid.origin[1] + gy * res;
      const sp = this.worldToScreen(wx, wy);
      ctx.fillRect(sp.x, sp.y - cellSize, cellSize, cellSize);
    }

    // Draw walkable borders
    if (scale > 3) {
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.08)';
      ctx.lineWidth = 0.5;
      for (const [gx, gy] of grid.walkable) {
        const hasRight = g.walkableSet.has((gx + 1) + ',' + gy);
        const hasUp = g.walkableSet.has(gx + ',' + (gy + 1));
        if (!hasRight || !hasUp) {
          const wx = grid.origin[0] + gx * res;
          const wy = grid.origin[1] + gy * res;
          const sp = this.worldToScreen(wx, wy);
          ctx.strokeRect(sp.x, sp.y - cellSize, cellSize, cellSize);
        }
      }
    }

    // Draw danger zones
    for (const dz of nav.danger_zones) {
      const sp = this.worldToScreen(dz.x, dz.y);
      const r = dz.radius * scale;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Draw trajectory
    if (g.trajectory && g.trajectory.length > 1) {
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.3)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < g.trajectory.length; i++) {
        const sp = this.worldToScreen(g.trajectory[i].x, g.trajectory[i].y);
        if (i === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      }
      ctx.stroke();
    }

    // Draw traversed path
    if (this.data.isNavigating && this._currentPoseIndex > 0) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      const ci = Math.floor(this._currentPoseIndex);
      const start = Math.max(0, ci - 50);
      for (let i = start; i <= ci && i < g.trajectory.length; i++) {
        const sp = this.worldToScreen(g.trajectory[i].x, g.trajectory[i].y);
        if (i === start) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      }
      ctx.stroke();
    }

    // Draw planned path
    if (this._plannedPath.length > 1) {
      // Path glow
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.15)';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < this._plannedPath.length; i++) {
        const sp = this.worldToScreen(this._plannedPath[i].x, this._plannedPath[i].y);
        if (i === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      }
      ctx.stroke();

      // Path core
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < this._plannedPath.length; i++) {
        const sp = this.worldToScreen(this._plannedPath[i].x, this._plannedPath[i].y);
        if (i === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      }
      ctx.stroke();

      // Direction arrows along path
      const step = Math.max(3, Math.floor(this._plannedPath.length / 12));
      for (let i = 0; i < this._plannedPath.length - 1; i += step) {
        const p1 = this._plannedPath[i];
        const p2 = this._plannedPath[Math.min(i + 1, this._plannedPath.length - 1)];
        const sp = this.worldToScreen((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
        const angle = Math.atan2(-(p2.y - p1.y), p2.x - p1.x);
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(angle);
        ctx.fillStyle = 'rgba(34, 197, 94, 0.7)';
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-3, -4);
        ctx.lineTo(-3, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Draw turn points
    for (const tp of this._turnPoints) {
      const sp = this.worldToScreen(tp.x, tp.y);
      ctx.fillStyle = 'rgba(252, 211, 77, 0.2)';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FCD34D';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tp.icon, sp.x, sp.y);
    }

    // Draw POIs
    if (g.pois) {
      for (const poi of g.pois) {
        const sp = this.worldToScreen(poi.x, poi.y);
        ctx.fillStyle = 'rgba(59, 130, 246, 0.15)';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(poi.icon, sp.x, sp.y - 16);
        if (scale > 5) {
          ctx.font = '10px sans-serif';
          ctx.fillStyle = '#94A3B8';
          ctx.fillText(poi.name, sp.x, sp.y + 18);
        }
      }
    }

    // Draw destination
    if (g.destination) {
      const sp = this.worldToScreen(g.destination.x, g.destination.y);
      const time = Date.now() / 1000;
      const pulse = 8 + Math.sin(time * 3) * 3;
      ctx.fillStyle = 'rgba(168, 85, 247, 0.15)';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, pulse + 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(168, 85, 247, 0.6)';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🎯', sp.x, sp.y - 16);
    }

    // Draw current position (blue dot)
    const curPose = g.userPos;
    if (curPose) {
      const sp = this.worldToScreen(curPose.x, curPose.y);
      const time = Date.now() / 1000;

      // Pulse ring
      const pulseR = ((time * 40) % 25);
      ctx.strokeStyle = `rgba(59, 130, 246, ${0.4 * (1 - pulseR / 25)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, pulseR, 0, Math.PI * 2);
      ctx.stroke();

      // Direction indicator
      const ci = Math.floor(this._currentPoseIndex);
      if (g.trajectory && ci < g.trajectory.length - 1) {
        const next = g.trajectory[Math.min(ci + 3, g.trajectory.length - 1)];
        const angle = Math.atan2(-(next.y - curPose.y), next.x - curPose.x);
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(angle);
        ctx.fillStyle = 'rgba(59, 130, 246, 0.5)';
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(7, -4);
        ctx.lineTo(7, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Blue dot gradient
      const grad = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, 9);
      grad.addColorStop(0, '#60A5FA');
      grad.addColorStop(0.5, '#3B82F6');
      grad.addColorStop(1, 'rgba(59, 130, 246, 0.3)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 9, 0, Math.PI * 2);
      ctx.fill();

      // White center
      ctx.fillStyle = 'white';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Scale bar
    this.drawScaleBar(ctx, cw, ch);
  },

  drawScaleBar(ctx, cw, ch) {
    const scaleM = 5;
    const scalePx = scaleM * this._transform.scale;
    const x = cw - 20 - scalePx;
    const y = ch - 20;
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + scalePx, y);
    ctx.moveTo(x, y - 4);
    ctx.lineTo(x, y + 4);
    ctx.moveTo(x + scalePx, y - 4);
    ctx.lineTo(x + scalePx, y + 4);
    ctx.stroke();
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'center';
    ctx.fillText(scaleM + 'm', x + scalePx / 2, y - 6);
  },
});

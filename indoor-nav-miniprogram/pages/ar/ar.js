const app = getApp();
const { planPath, getPathDistance } = require('../../utils/pathfinding');
const { renderAROverlay } = require('../../utils/arRenderer');

Page({
  data: {
    statusBarHeight: 44,
    isPositioned: false,
    isNavigating: false,
    speed: 3,
    speedLabel: '3x',
    destination: null,
    destName: '--',
    distToDestStr: '--',
    etaStr: '--',
    showTurnHint: false,
    turnIcon: '',
    turnText: '',
    turnDist: '',
    showDanger: false,
    dangerText: '',
    showArrived: false,
  },

  _arCanvas: null,
  _arCtx: null,
  _arW: 0,
  _arH: 0,
  _miniCanvas: null,
  _miniCtx: null,
  _miniW: 0,
  _miniH: 0,
  _animTimer: null,
  _lastTime: 0,
  _currentPoseIndex: 0,
  _plannedPath: [],
  _turnPoints: [],
  _heading: 0,
  _compassReady: false,

  onLoad() {
    const sysInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    this.setData({ statusBarHeight: sysInfo.statusBarHeight || 44 });
  },

  onReady() {
    this.initCanvases();
    this.startCompass();
  },

  onShow() {
    const g = app.globalData;

    // Sync state from global
    if (g.destination) {
      this.setData({
        destination: g.destination,
        destName: g.destination.name || '目的地',
      });
    }
    this.setData({ isPositioned: g.isPositioned });

    // Plan path if destination set
    if (g.destination && g.navigation) {
      this.doPlanPath();
    }

    // Restore navigation state
    if (g.isNavigating) {
      this.setData({ isNavigating: true });
    }

    this.startAnimation();
  },

  onHide() {
    this.stopAnimation();
  },

  onUnload() {
    this.stopAnimation();
    this.stopCompass();
  },

  // --- Canvas Init ---
  initCanvases() {
    const query = this.createSelectorQuery();

    // AR overlay canvas
    query.select('#arCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res[0]) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : wx.getSystemInfoSync().pixelRatio;
        canvas.width = res[0].width * dpr;
        canvas.height = res[0].height * dpr;
        ctx.scale(dpr, dpr);
        this._arCanvas = canvas;
        this._arCtx = ctx;
        this._arW = res[0].width;
        this._arH = res[0].height;
      });

    // Mini map canvas
    const query2 = this.createSelectorQuery();
    query2.select('#miniMapCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res[0]) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : wx.getSystemInfoSync().pixelRatio;
        canvas.width = res[0].width * dpr;
        canvas.height = res[0].height * dpr;
        ctx.scale(dpr, dpr);
        this._miniCanvas = canvas;
        this._miniCtx = ctx;
        this._miniW = res[0].width;
        this._miniH = res[0].height;
      });
  },

  // --- Compass ---
  startCompass() {
    wx.startCompass({
      success: () => {
        wx.onCompassChange((res) => {
          // Convert degrees to radians (compass: 0=N, 90=E)
          this._heading = (res.direction * Math.PI) / 180;
          this._compassReady = true;
        });
      },
      fail: () => {
        console.warn('Compass not available, using trajectory-based heading');
      }
    });
  },

  stopCompass() {
    wx.stopCompass();
  },

  // --- Path Planning ---
  doPlanPath() {
    const g = app.globalData;
    if (!g.destination || !g.navigation) return;

    const result = planPath(
      g.userPos.x, g.userPos.y,
      g.destination.x, g.destination.y,
      g.navigation.grid, g.walkableSet
    );

    this._plannedPath = result.path;
    this._turnPoints = result.turns;
    g.plannedPath = result.path;
    g.turnPoints = result.turns;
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

  onSpeedChange(e) {
    const v = e.detail.value;
    this.setData({ speed: v, speedLabel: v + 'x' });
  },

  scanPosition() {
    wx.scanCode({
      onlyFromCamera: true,
      scanType: ['qrCode'],
      success: (res) => {
        try {
          const data = JSON.parse(res.result);
          if (data.x !== undefined && data.y !== undefined) {
            app.globalData.userPos = { x: data.x, y: data.y, z: data.z || 0 };
            app.globalData.isPositioned = true;
            this.setData({ isPositioned: true });
            wx.vibrateShort({ type: 'medium' });
            wx.showToast({ title: '定位成功', icon: 'success' });
            if (app.globalData.destination) this.doPlanPath();
          }
        } catch (e) {
          wx.showToast({ title: '无法识别', icon: 'none' });
        }
      },
      fail: () => {
        // Fallback: use simulation
        const g = app.globalData;
        if (g.trajectory && g.trajectory.length > 0) {
          const t = g.trajectory[0];
          g.userPos = { x: t.x, y: t.y, z: t.z || 0 };
          g.isPositioned = true;
          this.setData({ isPositioned: true });
          wx.showToast({ title: '已使用模拟定位', icon: 'success' });
          if (g.destination) this.doPlanPath();
        }
      }
    });
  },

  goBack() { wx.navigateBack(); },
  goToMap() { wx.navigateTo({ url: '/pages/map/map' }); },

  onCameraError(e) {
    console.warn('Camera error:', e.detail);
    wx.showToast({ title: '摄像头不可用，使用模拟背景', icon: 'none' });
  },

  // --- Animation Loop ---
  startAnimation() {
    this._lastTime = Date.now();
    const loop = () => {
      this._animTimer = this._arCanvas
        ? this._arCanvas.requestAnimationFrame(loop)
        : setTimeout(loop, 16);
      this.updateAndRender();
    };
    loop();
  },

  stopAnimation() {
    if (this._animTimer && this._arCanvas) {
      this._arCanvas.cancelAnimationFrame(this._animTimer);
    }
    this._animTimer = null;
  },

  updateAndRender() {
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

        // Derive heading from trajectory if compass not available
        if (!this._compassReady && ci < g.trajectory.length - 1) {
          const next = g.trajectory[Math.min(ci + 3, g.trajectory.length - 1)];
          this._heading = Math.atan2(next.y - pose.y, next.x - pose.x);
        }
      }
    }

    // Check proximity to turns, dangers, destination (throttled)
    if (Math.floor(now / 200) !== Math.floor((now - dt * 1000) / 200)) {
      this.updateProximityAlerts();
    }

    // Render AR overlay
    this.renderAR(now / 1000);

    // Render mini map
    this.renderMiniMap();
  },

  updateProximityAlerts() {
    const g = app.globalData;
    const pos = g.userPos;

    // Turn hints
    let showTurn = false;
    let turnIcon = '', turnText = '', turnDist = '';
    for (const tp of this._turnPoints) {
      const d = Math.hypot(tp.x - pos.x, tp.y - pos.y);
      if (d < 6) {
        showTurn = true;
        turnIcon = tp.icon;
        turnText = '前方' + tp.label;
        turnDist = '距离 ' + d.toFixed(1) + 'm';
        break;
      }
    }

    // Danger zones
    let showDanger = false;
    let dangerText = '';
    if (g.navigation) {
      for (const dz of g.navigation.danger_zones) {
        const d = Math.hypot(dz.x - pos.x, dz.y - pos.y);
        if (d < dz.radius + 2.5) {
          showDanger = true;
          dangerText = '注意: ' + (dz.label || '危险区域');
          break;
        }
      }
    }

    // Destination
    let showArrived = false;
    let distStr = '--', etaStr = '--';
    if (g.destination) {
      const d = Math.hypot(g.destination.x - pos.x, g.destination.y - pos.y);
      distStr = d.toFixed(0) + 'm';
      etaStr = Math.ceil(d / 1.2) + 's';
      if (d < 2) {
        showArrived = true;
        wx.vibrateShort({ type: 'heavy' });
      }
    }

    this.setData({
      showTurnHint: showTurn, turnIcon, turnText, turnDist,
      showDanger, dangerText,
      showArrived,
      distToDestStr: distStr,
      etaStr: etaStr,
    });
  },

  renderAR(time) {
    const ctx = this._arCtx;
    if (!ctx) return;

    const g = app.globalData;
    const user = {
      x: g.userPos.x,
      y: g.userPos.y,
      heading: this._heading,
    };

    renderAROverlay(
      ctx,
      this._arW,
      this._arH,
      user,
      this._plannedPath,
      this._turnPoints,
      g.navigation ? g.navigation.danger_zones : [],
      g.destination,
      time
    );
  },

  renderMiniMap() {
    const ctx = this._miniCtx;
    if (!ctx) return;
    const w = this._miniW, h = this._miniH;
    const g = app.globalData;
    const nav = g.navigation;
    if (!nav) return;

    ctx.fillStyle = 'rgba(10, 22, 40, 0.9)';
    ctx.fillRect(0, 0, w, h);

    const b = nav.bounds;
    const scale = Math.min(w / (b.x_max - b.x_min + 4), h / (b.y_max - b.y_min + 4)) * 0.85;
    const ox = w / 2 - ((b.x_min + b.x_max) / 2) * scale;
    const oy = h / 2 + ((b.y_min + b.y_max) / 2) * scale;

    const toMini = (wx, wy) => ({ x: wx * scale + ox, y: -wy * scale + oy });

    // Walkable area (simplified - just draw every Nth cell for perf)
    ctx.fillStyle = 'rgba(59, 130, 246, 0.12)';
    const grid = nav.grid;
    const step = Math.max(1, Math.floor(grid.walkable.length / 200));
    for (let i = 0; i < grid.walkable.length; i += step) {
      const [gx, gy] = grid.walkable[i];
      const wx = grid.origin[0] + gx * grid.resolution;
      const wy = grid.origin[1] + gy * grid.resolution;
      const sp = toMini(wx, wy);
      const sz = grid.resolution * scale;
      ctx.fillRect(sp.x, sp.y - sz, sz, sz);
    }

    // Planned path
    if (this._plannedPath.length > 1) {
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < this._plannedPath.length; i++) {
        const sp = toMini(this._plannedPath[i].x, this._plannedPath[i].y);
        if (i === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      }
      ctx.stroke();
    }

    // User position
    const usp = toMini(g.userPos.x, g.userPos.y);
    ctx.fillStyle = '#3B82F6';
    ctx.beginPath();
    ctx.arc(usp.x, usp.y, 3, 0, Math.PI * 2);
    ctx.fill();

    // Heading indicator
    const hLen = 8;
    ctx.strokeStyle = '#60A5FA';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(usp.x, usp.y);
    ctx.lineTo(
      usp.x + Math.cos(this._heading) * hLen * scale / Math.abs(scale),
      usp.y - Math.sin(this._heading) * hLen * scale / Math.abs(scale)
    );
    ctx.stroke();

    // Destination
    if (g.destination) {
      const dsp = toMini(g.destination.x, g.destination.y);
      ctx.fillStyle = '#A855F7';
      ctx.beginPath();
      ctx.arc(dsp.x, dsp.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  },
});

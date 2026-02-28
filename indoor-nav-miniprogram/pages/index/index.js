const app = getApp();
const { getPathDistance } = require('../../utils/pathfinding');

Page({
  data: {
    statusBarHeight: 44,
    pois: [],
    isPositioned: false,
    userX: '0.00',
    userY: '0.00',
    trajectoryCount: 0,
    walkableCount: 0,
    dangerCount: 0,
    simMode: true,
  },

  onLoad() {
    const sysInfo = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    this.setData({ statusBarHeight: sysInfo.statusBarHeight || 44 });
  },

  onShow() {
    this.refreshData();
  },

  refreshData() {
    const g = app.globalData;
    if (!g.navigation || !g.pois) return;

    const pois = g.pois.map(p => {
      const dist = Math.hypot(p.x - g.userPos.x, p.y - g.userPos.y);
      return { ...p, distance: dist.toFixed(1) + 'm' };
    });

    this.setData({
      pois,
      isPositioned: g.isPositioned,
      userX: g.userPos.x.toFixed(2),
      userY: g.userPos.y.toFixed(2),
      trajectoryCount: g.trajectory ? g.trajectory.length : 0,
      walkableCount: g.navigation ? g.navigation.grid.walkable.length : 0,
      dangerCount: g.navigation ? g.navigation.danger_zones.length : 0,
    });
  },

  goToMap() {
    wx.navigateTo({ url: '/pages/map/map' });
  },

  goToAR() {
    wx.navigateTo({ url: '/pages/ar/ar' });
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
            wx.vibrateShort({ type: 'medium' });
            wx.showToast({ title: '定位成功', icon: 'success' });
            this.refreshData();
          } else {
            wx.showToast({ title: '无效的定位码', icon: 'none' });
          }
        } catch (e) {
          wx.showToast({ title: '无法识别定位码', icon: 'none' });
        }
      },
      fail: () => {
        // User cancelled or camera unavailable - use simulation position
        if (this.data.simMode && app.globalData.trajectory && app.globalData.trajectory.length > 0) {
          const t = app.globalData.trajectory[0];
          app.globalData.userPos = { x: t.x, y: t.y, z: t.z || 0 };
          app.globalData.isPositioned = true;
          wx.showToast({ title: '已使用模拟定位', icon: 'success' });
          this.refreshData();
        }
      }
    });
  },

  selectPoi(e) {
    const idx = e.currentTarget.dataset.index;
    const poi = this.data.pois[idx];
    if (!poi) return;

    app.globalData.destination = { x: poi.x, y: poi.y, name: poi.name };

    wx.showActionSheet({
      itemList: ['在地图中查看', 'AR导航前往'],
      success: (res) => {
        if (res.tapIndex === 0) {
          wx.navigateTo({ url: '/pages/map/map' });
        } else {
          wx.navigateTo({ url: '/pages/ar/ar' });
        }
      }
    });
  },

  toggleSimMode(e) {
    const simMode = e.detail.value;
    this.setData({ simMode });
    if (simMode && app.globalData.trajectory && app.globalData.trajectory.length > 0) {
      const t = app.globalData.trajectory[0];
      app.globalData.userPos = { x: t.x, y: t.y, z: t.z || 0 };
      app.globalData.isPositioned = true;
      this.refreshData();
    }
  },
});

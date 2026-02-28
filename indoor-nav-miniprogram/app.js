App({
  globalData: {
    trajectory: null,
    navigation: null,
    pois: null,
    // Current user state
    userPos: { x: 0, y: 0, z: 0 },
    heading: 0,           // compass heading in radians
    destination: null,     // { x, y, name }
    plannedPath: [],
    turnPoints: [],
    isPositioned: false,   // whether user has been positioned
    isNavigating: false,
    currentPoseIndex: 0,
    walkableSet: null,
  },

  onLaunch() {
    this.loadData();
  },

  loadData() {
    try {
      const trajectory = require('./data/trajectory.json');
      const navigation = require('./data/navigation.json');
      const pois = require('./data/pois.json');
      
      this.globalData.trajectory = trajectory;
      this.globalData.navigation = navigation;
      this.globalData.pois = pois;

      // Build walkable set for fast lookup
      const ws = new Set();
      for (const [gx, gy] of navigation.grid.walkable) {
        ws.add(gx + ',' + gy);
      }
      this.globalData.walkableSet = ws;

      // Set initial position to first trajectory point
      if (trajectory.length > 0) {
        this.globalData.userPos = {
          x: trajectory[0].x,
          y: trajectory[0].y,
          z: trajectory[0].z || 0
        };
      }

      console.log('Data loaded:', trajectory.length, 'poses,', navigation.grid.walkable.length, 'walkable cells');
    } catch (e) {
      console.error('Failed to load data:', e);
    }
  }
});

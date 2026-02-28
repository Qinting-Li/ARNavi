"""Prepare data for WeChat Mini Program - copy and optimize data files."""
import json, os, shutil

SRC = r'E:\BaiduNetdiskDownload\indoor-nav-demo\static\data'
DST = r'E:\BaiduNetdiskDownload\indoor-nav-miniprogram\data'
os.makedirs(DST, exist_ok=True)

# Copy trajectory (downsample to every 2nd point for mobile perf)
with open(os.path.join(SRC, 'trajectory.json'), 'r') as f:
    traj = json.load(f)
sampled = traj[::2]  # every 2nd point
print(f"Trajectory: {len(traj)} -> {len(sampled)} points")
with open(os.path.join(DST, 'trajectory.json'), 'w') as f:
    json.dump(sampled, f, separators=(',', ':'))

# Copy navigation data as-is
shutil.copy2(os.path.join(SRC, 'navigation.json'), os.path.join(DST, 'navigation.json'))
with open(os.path.join(SRC, 'navigation.json'), 'r') as f:
    nav = json.load(f)
print(f"Navigation: grid {nav['grid']['width']}x{nav['grid']['height']}, {len(nav['grid']['walkable'])} walkable, {len(nav['danger_zones'])} dangers")

# Create POI data for the mini program
pois = [
    {"id": 0, "name": "大厅入口", "icon": "🚪", "x": nav['bounds']['x_min'] + 3, "y": (nav['bounds']['y_min'] + nav['bounds']['y_max']) / 2, "desc": "主入口"},
    {"id": 1, "name": "阅览区A", "icon": "📖", "x": (nav['bounds']['x_min'] + nav['bounds']['x_max']) / 2, "y": nav['bounds']['y_min'] + 5, "desc": "安静阅读区"},
    {"id": 2, "name": "服务台", "icon": "🏢", "x": nav['bounds']['x_min'] + 8, "y": (nav['bounds']['y_min'] + nav['bounds']['y_max']) / 2 - 3, "desc": "咨询服务"},
    {"id": 3, "name": "电梯间", "icon": "🛗", "x": nav['bounds']['x_max'] - 5, "y": nav['bounds']['y_max'] - 5, "desc": "上下楼层"},
    {"id": 4, "name": "休息区", "icon": "☕", "x": (nav['bounds']['x_min'] + nav['bounds']['x_max']) / 2 + 3, "y": nav['bounds']['y_max'] - 4, "desc": "休息饮水"},
    {"id": 5, "name": "展览厅", "icon": "🖼️", "x": nav['bounds']['x_max'] - 8, "y": (nav['bounds']['y_min'] + nav['bounds']['y_max']) / 2, "desc": "展览展示"},
]
# Snap POIs to nearest walkable cell
grid = nav['grid']
walkable_set = set((w[0], w[1]) for w in grid['walkable'])
for poi in pois:
    gx = int((poi['x'] - grid['origin'][0]) / grid['resolution'])
    gy = int((poi['y'] - grid['origin'][1]) / grid['resolution'])
    best = None
    best_d = float('inf')
    for wx, wy in grid['walkable']:
        d = (wx - gx)**2 + (wy - gy)**2
        if d < best_d:
            best_d = d
            best = (wx, wy)
    if best:
        poi['x'] = round(grid['origin'][0] + best[0] * grid['resolution'] + grid['resolution']/2, 2)
        poi['y'] = round(grid['origin'][1] + best[1] * grid['resolution'] + grid['resolution']/2, 2)

with open(os.path.join(DST, 'pois.json'), 'w', encoding='utf-8') as f:
    json.dump(pois, f, ensure_ascii=False, separators=(',', ':'))
print(f"POIs: {len(pois)} locations")

for fn in os.listdir(DST):
    size = os.path.getsize(os.path.join(DST, fn))
    print(f"  {fn}: {size/1024:.1f} KB")
print("Done!")

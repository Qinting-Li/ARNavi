"""Prepare data for the indoor navigation demo."""
import json
import os
import shutil
import csv
import math

DATA_DIR = r'E:\BaiduNetdiskDownload\project_data'
OUT_DIR = r'E:\BaiduNetdiskDownload\indoor-nav-demo\static\data'
os.makedirs(OUT_DIR, exist_ok=True)

# 1. Copy trajectory.json
shutil.copy(os.path.join(DATA_DIR, 'trajectory.json'), os.path.join(OUT_DIR, 'trajectory.json'))
print("Copied trajectory.json")

# 2. Copy thumb.jpg
shutil.copy(os.path.join(DATA_DIR, 'LCC', 'thumb.jpg'), os.path.join(OUT_DIR, 'thumb.jpg'))
print("Copied thumb.jpg")

# 3. Parse OBJ mesh and create simplified JSON for Three.js
obj_path = None
for f in os.listdir(os.path.join(DATA_DIR, 'LCC')):
    if f.endswith('.obj'):
        obj_path = os.path.join(DATA_DIR, 'LCC', f)
        break

print(f"Processing OBJ: {obj_path}")
vertices = []
faces = []
with open(obj_path, 'r', errors='ignore') as f:
    for line in f:
        if line.startswith('v '):
            parts = line.split()
            vertices.append([float(parts[1]), float(parts[2]), float(parts[3])])
        elif line.startswith('f '):
            parts = line.split()[1:]
            # OBJ faces can be v, v/vt, v/vt/vn, v//vn
            face_indices = []
            for p in parts:
                idx = int(p.split('/')[0]) - 1  # OBJ is 1-indexed
                face_indices.append(idx)
            # Triangulate if more than 3 vertices
            for i in range(1, len(face_indices) - 1):
                faces.append([face_indices[0], face_indices[i], face_indices[i+1]])

print(f"Vertices: {len(vertices)}, Triangles: {len(faces)}")

# Save mesh as JSON
mesh_data = {
    'vertices': vertices,
    'faces': faces
}
with open(os.path.join(OUT_DIR, 'mesh.json'), 'w') as f:
    json.dump(mesh_data, f)
print(f"Saved mesh.json ({os.path.getsize(os.path.join(OUT_DIR, 'mesh.json'))/1024:.0f} KB)")

# 4. Create 2D floor plan data - extract floor vertices (z close to 0)
# and wall outlines from the mesh
floor_vertices = []
wall_edges = []

# Extract all triangles and classify by height
floor_tris = []  # z < 0.3
wall_tris = []   # mixed z values
ceil_tris = []   # z > 2.5

for face in faces:
    v0, v1, v2 = vertices[face[0]], vertices[face[1]], vertices[face[2]]
    avg_z = (v0[2] + v1[2] + v2[2]) / 3
    min_z = min(v0[2], v1[2], v2[2])
    max_z = max(v0[2], v1[2], v2[2])
    z_span = max_z - min_z
    
    if avg_z < 0.5:
        floor_tris.append(face)
    elif z_span > 0.5:  # wall
        wall_tris.append(face)

print(f"Floor triangles: {len(floor_tris)}, Wall triangles: {len(wall_tris)}")

# 5. Create a grid-based occupancy map for path planning
# Grid resolution: 0.5m per cell
GRID_RES = 0.5
x_min = min(v[0] for v in vertices)
x_max = max(v[0] for v in vertices)
y_min = min(v[1] for v in vertices)
y_max = max(v[1] for v in vertices)

# Add margin
x_min -= 1
x_max += 1
y_min -= 1
y_max += 1

grid_w = int((x_max - x_min) / GRID_RES) + 1
grid_h = int((y_max - y_min) / GRID_RES) + 1

print(f"Grid size: {grid_w} x {grid_h}")
print(f"World bounds: x=[{x_min:.1f}, {x_max:.1f}], y=[{y_min:.1f}, {y_max:.1f}]")

# Mark cells as walkable based on trajectory data
# Load full trajectory
walkable = [[0]*grid_w for _ in range(grid_h)]

with open(os.path.join(DATA_DIR, 'project_data', 'poses.csv'), 'r') as f:
    for line in f:
        line = line.strip()
        if not line:
            continue
        parts = line.split(',')
        x, y = float(parts[1]), float(parts[2])
        gx = int((x - x_min) / GRID_RES)
        gy = int((y - y_min) / GRID_RES)
        # Mark this cell and neighbors as walkable
        for dx in range(-2, 3):
            for dy in range(-2, 3):
                nx, ny = gx + dx, gy + dy
                if 0 <= nx < grid_w and 0 <= ny < grid_h:
                    walkable[ny][nx] = 1

# Also mark floor triangle areas as walkable
for face in floor_tris:
    v0, v1, v2 = vertices[face[0]], vertices[face[1]], vertices[face[2]]
    # Bounding box of triangle
    min_x = min(v0[0], v1[0], v2[0])
    max_x = max(v0[0], v1[0], v2[0])
    min_y = min(v0[1], v1[1], v2[1])
    max_y = max(v0[1], v1[1], v2[1])
    
    for gx in range(int((min_x - x_min) / GRID_RES), int((max_x - x_min) / GRID_RES) + 1):
        for gy in range(int((min_y - y_min) / GRID_RES), int((max_y - y_min) / GRID_RES) + 1):
            if 0 <= gx < grid_w and 0 <= gy < grid_h:
                walkable[gy][gx] = 1

# Compress walkable grid as list of walkable cells
walkable_cells = []
for gy in range(grid_h):
    for gx in range(grid_w):
        if walkable[gy][gx]:
            walkable_cells.append([gx, gy])

print(f"Walkable cells: {len(walkable_cells)} / {grid_w * grid_h}")

# 6. Define some danger zones (stairs, obstacles) based on z-height changes
# Find areas where z changes rapidly in the trajectory
danger_zones = []
with open(os.path.join(DATA_DIR, 'project_data', 'poses.csv'), 'r') as f:
    prev_z = None
    prev_x = None
    prev_y = None
    for line in f:
        line = line.strip()
        if not line:
            continue
        parts = line.split(',')
        x, y, z = float(parts[1]), float(parts[2]), float(parts[3])
        if prev_z is not None:
            dz = abs(z - prev_z)
            if dz > 0.05:  # Significant height change = potential stairs
                danger_zones.append({
                    'x': round((x + prev_x) / 2, 2),
                    'y': round((y + prev_y) / 2, 2),
                    'type': 'stairs',
                    'label': '台阶注意' if dz > 0.1 else '地面不平'
                })
        prev_z = z
        prev_x = x
        prev_y = y

# Deduplicate danger zones (cluster nearby ones)
clustered_dangers = []
used = [False] * len(danger_zones)
for i, dz in enumerate(danger_zones):
    if used[i]:
        continue
    cluster = [dz]
    used[i] = True
    for j in range(i+1, len(danger_zones)):
        if used[j]:
            continue
        dist = math.sqrt((dz['x'] - danger_zones[j]['x'])**2 + (dz['y'] - danger_zones[j]['y'])**2)
        if dist < 2.0:
            cluster.append(danger_zones[j])
            used[j] = True
    avg_x = sum(d['x'] for d in cluster) / len(cluster)
    avg_y = sum(d['y'] for d in cluster) / len(cluster)
    clustered_dangers.append({
        'x': round(avg_x, 2),
        'y': round(avg_y, 2),
        'type': cluster[0]['type'],
        'label': cluster[0]['label'],
        'radius': 1.5
    })

print(f"Danger zones found: {len(clustered_dangers)}")

# Save navigation data
nav_data = {
    'grid': {
        'resolution': GRID_RES,
        'width': grid_w,
        'height': grid_h,
        'origin': [round(x_min, 2), round(y_min, 2)],
        'walkable': walkable_cells
    },
    'bounds': {
        'x_min': round(x_min, 2),
        'x_max': round(x_max, 2),
        'y_min': round(y_min, 2),
        'y_max': round(y_max, 2)
    },
    'danger_zones': clustered_dangers
}

with open(os.path.join(OUT_DIR, 'navigation.json'), 'w') as f:
    json.dump(nav_data, f)
print(f"Saved navigation.json")

# 7. Extract wall outlines for 2D map rendering
# Get edges from wall triangles that are at a specific height slice
wall_lines = []
slice_z = 1.0  # slice at 1m height
tolerance = 0.3

for face in faces:
    v0, v1, v2 = vertices[face[0]], vertices[face[1]], vertices[face[2]]
    verts = [v0, v1, v2]
    
    # Check if this triangle intersects the slice plane
    above = [v[2] > slice_z + tolerance for v in verts]
    below = [v[2] < slice_z - tolerance for v in verts]
    
    if any(above) and any(below):
        # This triangle crosses the slice - extract the edge at this height
        for i in range(3):
            j = (i + 1) % 3
            if (verts[i][2] <= slice_z and verts[j][2] <= slice_z) or \
               abs(verts[i][2] - slice_z) < tolerance or abs(verts[j][2] - slice_z) < tolerance:
                wall_lines.append([
                    round(verts[i][0], 2), round(verts[i][1], 2),
                    round(verts[j][0], 2), round(verts[j][1], 2)
                ])

# Deduplicate and simplify wall lines
unique_walls = list(set(tuple(w) for w in wall_lines))
print(f"Wall lines at z={slice_z}: {len(unique_walls)}")

map_data = {
    'walls': [list(w) for w in unique_walls[:5000]],  # Limit for performance
    'bounds': nav_data['bounds']
}

with open(os.path.join(OUT_DIR, 'map2d.json'), 'w') as f:
    json.dump(map_data, f)
print(f"Saved map2d.json")

print("\n=== Data preparation complete! ===")

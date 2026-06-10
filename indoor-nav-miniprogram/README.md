# Indoor AR Navigation System

An indoor AR navigation system based on real indoor scanning data. It supports QR-code localization, 2D path planning, and AR-based visual route guidance.

## Features

### 2D Indoor Map

* Walkable area visualization
* Real-time user position display
* A* path planning with path smoothing
* Hazard area marking, such as stairs
* POI-based destination selection
* Map zooming and panning

### AR Navigation

* Live camera view with AR overlay
* Virtual path ribbon for route guidance
* Animated direction arrows
* Turn prompts at key corners
* Hazard warnings near risky areas
* Destination marker and arrival animation
* Distance and estimated arrival time display
* Mini map for auxiliary navigation
* 3D-to-2D perspective projection for AR rendering

### Indoor Localization

* QR-code-based position initialization
* Simulation mode using recorded trajectory data
* Compass-based heading estimation

## Project Structure

```text
indoor-nav/
├── app.js                    # Global logic and data loading
├── app.json                  # Application configuration
├── app.wxss                  # Global styles
├── project.config.json       # Project configuration
├── sitemap.json
├── data/
│   ├── trajectory.json       # Sampled trajectory data
│   ├── navigation.json       # Navigation grid and hazard regions
│   └── pois.json             # Points of interest
├── utils/
│   ├── pathfinding.js        # A* path planning
│   └── arRenderer.js         # AR rendering module
├── pages/
│   ├── index/                # Home page
│   ├── map/                  # 2D map page
│   └── ar/                   # AR navigation page
└── prepare_mp_data.py        # Data preprocessing script
```

## Usage

### 1. Open the Project

Import the project folder into the target development environment.

### 2. Load Navigation Data

The system reads indoor navigation data from the `data/` directory:

* `trajectory.json`
* `navigation.json`
* `pois.json`

### 3. Run Navigation

1. Select a destination from the POI list.
2. Open the 2D map or AR navigation page.
3. Start navigation.
4. Follow the planned route on the map or through the AR overlay.

## QR-Code Localization

Place QR codes at known indoor positions. Each QR code should contain:

```json
{"x": 5.0, "y": 10.0, "z": 0}
```

After scanning, the user position is initialized from the QR-code coordinates.

## Simulation Mode

Simulation mode allows testing without physical QR codes.

1. Enable simulation mode.
2. Select a destination.
3. Start navigation.
4. The system simulates movement along the recorded trajectory.

## Technology Stack

* JavaScript-based application framework
* Canvas 2D rendering
* A* path planning
* 3D-to-2D perspective projection
* Camera-based AR overlay
* Compass-based heading estimation
* QR-code localization

## Data Source

The navigation data is generated from real indoor LiDAR scanning data:

* Trajectory points sampled from `poses.csv`
* Navigation grid generated from the OBJ mesh
* Hazard regions detected from height variation

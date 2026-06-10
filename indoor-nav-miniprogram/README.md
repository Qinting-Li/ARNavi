# Indoor AR Navigation WeChat Mini Program

An AR-based indoor navigation mini program built on real indoor scanning data. It supports QR-code-based localization, 2D map-based path planning, and AR virtual path guidance.

## Features

### 2D Indoor Map

* Visualization of walkable areas based on a grid-based indoor map
* Real-time user localization with a blue position marker and pulse animation
* A* shortest-path planning with path smoothing
* Hazard area annotation, including stairs and other risky zones
* POI-based destination navigation
* Two-finger zooming and drag-based map panning

### AR Navigation Mode

* Real-world camera view through the mobile device
* **Virtual path ribbon** with multi-layer glowing effects: outer glow, inner highlight, and core guidance line
* **Directional arrows** animated along the navigation path
* **Turn instruction cards** displayed at key turning points, including left-turn and right-turn prompts
* **Hazard warnings** with red warning triangles and pulse animations when the user approaches stairs or other hazardous areas
* **Destination marker** using a rotating diamond icon with expanding halo effects and arrival animation
* **Distance information bar** showing remaining distance and estimated arrival time in real time
* **Mini map** in the lower-right corner for auxiliary navigation
* **Perspective projection rendering**, converting 3D world coordinates into 2D screen coordinates to simulate an AR navigation view

### Indoor Localization

* **QR-code localization**: users scan QR codes placed at known indoor locations to obtain accurate position information
* **Simulation mode**: uses pre-recorded trajectory data to simulate walking without requiring physical QR-code scanning
* **Compass-based orientation**: uses the mobile device compass to estimate the user’s heading

## Project Structure

```text
indoor-nav-miniprogram/
├── app.js                    # Global logic and data loading
├── app.json                  # Mini program configuration
├── app.wxss                  # Global styles
├── project.config.json       # Project configuration
├── sitemap.json
├── data/
│   ├── trajectory.json       # Trajectory data with 227 sampled points
│   ├── navigation.json       # Navigation grid and hazard regions
│   └── pois.json             # Points of interest
├── utils/
│   ├── pathfinding.js        # A* path-planning algorithm
│   └── arRenderer.js         # AR canvas rendering engine
├── pages/
│   ├── index/                # Home page: overview, POI list, and quick access
│   ├── map/                  # 2D map page: canvas rendering and path planning
│   └── ar/                   # AR navigation page: camera view with canvas overlay
└── prepare_mp_data.py        # Data preprocessing script
```

## Usage

### 1. Install WeChat DevTools

Download and install [WeChat DevTools](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html).

### 2. Import the Project

1. Open WeChat DevTools.
2. Select **Import Project**.
3. Choose the `indoor-nav-miniprogram` directory.
4. Use a test AppID if an official AppID is not available.
5. Click **Import**.

### 3. Configure the Development Environment

* In **Details → Local Settings**, enable **Do not verify valid domain names** during development.
* Ensure that **ES6 to ES5 conversion** is enabled.

### 4. Run the Mini Program

* Click **Compile** to preview the mini program in the simulator.
* Click **Preview** to generate a QR code and test the mini program on a real mobile device using WeChat.

### 5. QR-Code Localization on a Real Device

Place QR codes at key indoor locations. Each QR code should contain position data in the following JSON format:

```json
{"x": 5.0, "y": 10.0, "z": 0}
```

After scanning the QR code, the user’s indoor position is initialized accurately.

## Simulated Navigation

After enabling **Simulation Mode** on the home page:

1. Select a destination from the POI list.
2. Enter either the 2D map page or the AR navigation page.
3. Tap **Start Navigation**.
4. The system will simulate user movement along the pre-recorded trajectory.
5. The simulation speed can be adjusted from 1x to 20x.

## Technology Stack

* **Native WeChat Mini Program Framework**: WXML, WXSS, and JavaScript
* **Canvas 2D API**: used for 2D map rendering and AR overlay rendering
* **A* Path Planning**: grid-based indoor shortest-path search
* **Perspective Projection**: transformation from 3D world coordinates to 2D screen coordinates for AR-style visualization
* **Compass API**: used to estimate device orientation
* **QR Code Scanning API**: used for indoor position initialization

## Data Sources

The system is built on real indoor space data collected through LiDAR scanning and processed into the following components:

* **Trajectory points**: sampled from `poses.csv`
* **Navigation grid**: generated from the OBJ mesh to represent walkable and non-walkable areas
* **Hazard regions**: automatically detected based on height variation, including stairs and similar risk areas

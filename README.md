🧭 ARNavi: Augmented Reality Indoor Navigation

ARNavi is a lightweight 3D spatial reconstruction and real-time augmented reality (AR) indoor navigation system.

Designed as a flexible and decoupled architecture, ARNavi provides an end-to-end pipeline from raw spatial data processing to immersive AR visualization, enabling seamless integration across multiple front-end platforms.


🚀 System Pipeline

ARNavi transforms physical environments into structured navigable spaces through the following stages:

Raw Spatial Data (LiDAR / Structured Light)
        ↓
3D Mesh Reconstruction
        ↓
Floor Plane Extraction
        ↓
Structured Navigation Grid (81 × 93)
        ↓
A* Pathfinding + Path Smoothing
        ↓
AR Overlay Rendering

The system:

Converts complex 3D meshes into structured 2D navigation matrices

Identifies walkable areas and restricted/danger zones

Applies optimized A* search with trajectory smoothing

Projects calculated navigation cues directly onto the user's real-world viewpoint


⚙️ Core Features
1️⃣ Spatial Modeling

Processes raw 3D meshes (~60K vertices, 112K faces)

Extracts walkable floor planes

Constructs an 81 × 93 structured navigation grid

Detects localized restricted or danger zones

2️⃣ Pathfinding Engine

Optimized A* shortest-path search

Path smoothing to remove jagged or robotic motion

Distance computation and ETA estimation

Semantic node detection for turn instructions

3️⃣ AR Rendering

Real-time path projection onto live camera feed

Directional arrows and trajectory ribbons

Context-aware spatial warnings

Multi-layer visual effects for enhanced depth perception

Perspective ground grid for spatial alignment


🏗 Deployment Architecture

The core navigation engine and AR rendering pipeline are fully decoupled from the front-end interface layer.

This architecture ensures strong cross-platform portability:

Native Mobile Applications (iOS / Android)

WeChat Mini Program Plugin Integration

Web-Based Deployment (WebGL + Python Backend)

Because the algorithmic core is independent of UI implementation, the system can be adapted to new platforms without modifying pathfinding or spatial processing logic.


📂 Repository Structure
ARNavi/
├── indoor-nav-demo/            # Web-based prototype (Flask + WebGL)
├── indoor-nav-miniprogram/     # WeChat Mini Program prototype

The repository demonstrates cross-platform deployment capability through two prototype implementations.

⚠ Note:
Large binary reconstruction files (.obj) and full-scale raw trajectory datasets are intentionally excluded to maintain repository portability.


🌍 Application Scenarios

Smart campus indoor navigation

Hospital and medical facility guidance

Commercial mall AR navigation systems

Robotics visualization interfaces

Spatial computing research platforms


🔬 Research Significance

ARNavi demonstrates:

A complete pipeline from spatial reconstruction to AR navigation

Decoupled system design enabling scalable deployment

Integration of geometric modeling, algorithmic routing, and immersive rendering

Practical AR-guided spatial cognition enhancement

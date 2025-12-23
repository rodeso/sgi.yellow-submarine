# SGI 2025/2026 - PW2

## Group T01G06
| Name             | Number    | E-Mail             |
| ---------------- | --------- | ------------------ |
| Pedro Santos     | 202205900 | up202205900@up.pt  |
| Rodrigo de Sousa | 202205751 | up202205751@up.pt  |
| Rui Borges       | 202207475 | up202207475@up.pt  |

----
## Project Information

### Scene Overview
This project presents an interactive underwater aquarium / marine ecosystem featuring a rich collection of animated elements including fish schools, corals, rocks, starfish, terrain, particles, and a user-controlled submarine. The implementation demonstrates advanced computer graphics techniques including procedural generation, animation systems, collision detection, custom shaders, and performance optimizations.

**Entry point:** [index.html](index.html)

---

### Cameras, Primitives, and Transformations

#### Implementation
- **Camera System:** Implemented multiple camera perspectives (free-fly, underwater view, fixed aquarium view) switchable through the 2D GUI interface.
- **Scene Graph Structure:** Created hierarchical organization with dedicated groups for terrain, rocks, corals, starfish, fish, and other elements.
- **Object3D Subclasses:** Developed custom classes for each element type (MyRock, MyCoral, MyStarfish, MyFish, MySubmarine, MyVent) as subclasses of THREE.Object3D.
- **Basic Geometry:** Initial implementation used primitive placeholders (spheres, cubes, cylinders) positioned across a procedurally generated seafloor.
- **Seafloor Terrain:** Created tessellated plane geometry with procedural sand texture, normal map, and displacement map for surface detail.
- **GUI Controls:** Added wireframe/fill mode toggle and camera switching controls.

*![Screenshot: Scene structure](screenshots/1.png)*

---

### BufferGeometry, LOD, L-Systems

#### Implementation
- **Custom Fish Geometry:** Replaced placeholder geometry with custom BufferGeometry defining vertices and triangle connectivity. Parameterized constructor allows variation in body proportions, fin sizes, and colors. Added dorsal and belly fins as sub-objects for animation.
- **Stochastic L-Systems:** Implemented L-Systems with probabilities to generate varied coral structures. Each coral has 5-10 complexity levels with recursive branching.
- **Level of Detail (LOD):** Implemented distance-based LOD for both fish and corals:
  - Corals: Three LOD levels (High <10m, Mid 10-15m, Low >15m)
  - Mid-level LOD uses instanced mesh merging to reduce draw calls
  - Fish: Distance-based geometry simplification
- **Scene Graph Improvements:** Refined parent/child relationships for efficient hierarchy management and updates.

*![Screenshot: Custom geometry and LOD](screenshots/2.png)*

---

### Animation

#### Implementation
- **Fish Skeletal Animation:** Implemented simple skeleton system with 2-3 bone segments forming the fish spine. Each vertex has associated weights for bone influence, enabling realistic body bending.
- **Bone Animation:** Periodic left-right movement of front and back joints creates swimming motion with body deformation.
- **Keyframe Animation:** Created animation system accepting position sequences and timing information. Applied to individual fish for path-following behavior with automatic orientation updates.
- **Coral Swaying:** Implemented gentle swaying animation for corals using vertex shader displacement based on sine wave functions.
- **Animation Timing:** Integrated with main update loop using delta time for frame-rate independent animation.

(No screenshot for this section as animations are dynamic)

---

### Interaction

#### Implementation
- **Submarine Control:**
  - Geometry: Horizontal capsule hull with vertical cylinder hatch and L-shaped periscope tube
  - Keyboard controls: W/S (forward/backward speed), A/D (left/right direction), P/L (ascent/descent)
  - Physics: Realistic underwater movement with inertia and damping
  - First-person camera follows submarine position and orientation
  
- **Flocking System (Boids):** Implemented Reynolds' rules for schooling fish behavior:
  - **Rule 1 - Separation:** Fish maintain distance from neighbors
  - **Rule 2 - Alignment:** Fish align velocity with nearby flock members
  - **Rule 3 - Cohesion:** Fish move toward the center of local flockmates
  - **Avoidance Rule:** Fish detect and evade dangerous entities (submarine, obstacles)
  - Flock consists of individual fish with local neighbor calculations
  
- **UI Controls:** Added GUI controls for flocking parameters (separation distance, alignment weight, cohesion weight, avoidance strength) and camera view selection.

*![Screenshot: Submarine control and fish flocking](screenshots/3.png)*

---

### Indexing Techniques, Intersection and Collision Detection

#### Implementation
- **BVH Integration:** Integrated three-mesh-bvh library (https://github.com/gkjohnson/three-mesh-bvh) for efficient spatial indexing:
  - Implemented SAH (Surface Area Heuristic) strategy for optimal tree construction
  - Per-mesh BVH options based on triangle count
  - Applied to all collidable geometry: submarine, corals, rocks, seafloor, TVs
  
- **Acceleration Toggle:** GUI control switches between BVH-accelerated and brute-force implementations for performance comparison.

- **Proximity Queries:** BVH accelerates flocking neighbor identification:
  - Each fish queries nearby entities (other fish, obstacles, submarine) efficiently
  - Spatial queries replace exhaustive iteration through all scene objects
  
- **Intersection Queries (Picking):** Mouse-based object selection using BVH-accelerated raycasting:
  - Click to select entities (submarine, corals, rocks, fish)
  - Selected entity highlighted via material modification
  - Previous selection automatically deselected
  
- **Collision Detection:** Real-time submarine collision with terrain and obstacles using BVH shapecast with penetration resolution and surface normal calculations.

*![Screenshot: BVH visualization and collision detection](screenshots/4.png)*

---

### Advanced Textures

#### Implementation
- **Texture Application:** Applied textures to multiple objects:
  - Seafloor: Sand albedo, normal, displacement maps
  - Corals: Custom coral texture with proper UV mapping
  - Fish: Scale texture pattern
  - Submarine: Hull texturing
  - Starfish: Coral texture reused
  
- **Bump Mapping:** Applied bump map to rocks to simulate fine surface irregularities (grooves, cracks) without additional geometry.

- **Displacement Mapping:** Used on tessellated seafloor (160×160 segments) to enhance surface detail and realism with actual geometric displacement.

- **MIPMAPs:** Enabled mipmapping on all textures to optimize rendering at various distances and prevent aliasing artifacts (shimmering/flickering).

- **Anisotropic Filtering:** Configured maximum anisotropy on textures viewed at steep angles (seafloor, corals) to improve visual quality.

- **Video Texture:** Implemented looping video playback (sea.mp4) on two retro diving-helmet TV objects using THREE.VideoTexture with proper color space handling (SRGB).

- **Perlin Noise Shader:** Created GLSL shader generating Perlin noise applied to corals and fish for natural, non-repeating color variation and subtle distortion effects.

- **Texture Optimization:** All textures sized appropriately (128×128 to 1024×1024) with texture caching system to prevent duplicate GPU uploads.

*![Screenshot: Advanced texturing on corals](screenshots/5.png)*

---

### Lighting & Shadows

#### Implementation
- **Main Light Source:** Directional light representing sun rays penetrating water:
  - Blueish tone (RGB: #2d4b96)
  - Intensity: 15
  - Position: (0, 20, 0)
  
- **Shadow Configuration:**
  - Shadow map resolution: 2048×2048
  - Optimized shadow camera frustum covering main scene area
  - Submarine, corals, rocks cast shadows
  - Seafloor and static objects receive shadows
  
- **Submarine Front Light:** Spotlight pointing forward and downward:
  - Yellowish tone for realistic underwater illumination
  - Stronger distance attenuation simulating water absorption
  - Casts shadows on environment
  - GUI controls for color and intensity
  
- **Periscope Warning Light:** Red flashing light attached to periscope with adjustable frequency via GUI.

- **Ambient Light:** Subtle underwater ambient (RGB: #2d4b96, intensity: 0.3) for base illumination.

- **Light Attenuation:** Configured stronger-than-default attenuation for submarine lights to simulate light scattering/absorption in water.

*![Screenshot: Lighting and dynamic shadows](screenshots/6.png)*

---

### Shaders and HUD

#### Implementation
- **Depth of Field:** Used EffectComposer to add Bokeh DOF effect to free-fly camera:
  - Configurable focus distance and aperture via GUI
  - Simulates lens blur for distant objects
  
- **Shield Effect:** Applied animated shield shader to submarine:
  - Hexagonal pattern with energy ripples
  - Activatable via GUI toggle
  - Uses simpler proxy geometry for performance
  
- **Periscope HUD:** Complex shader-based HUD combining multiple layers:
  - **Base Camera View:** Scene rendering through periscope
  - **Depth of Field:** Applied to periscope view
  - **Color Tint:** Greenish/yellowish tint for aged optics feel
  - **Lens Scratches/Dirt:** Texture overlay simulating wear
  - **Crosshair:** Centered targeting reticle (texture)
  - **Circular Clip:** Viewport cutoff with black border simulating lens viewing
  
- **Text Overlay (HUD):** Submarine coordinates displayed using spritesheet-based text rendering:
  - Real-time position updates
  - Custom TextRenderer class for efficient text rendering
  - Shows X, Y, Z coordinates and submarine angle

*![Screenshot: Periscope HUD with all effects](screenshots/7.png)*

---

### Particle Systems

#### Implementation
- **Marine Snow:** Slow-falling organic particles (800 instances):
  - Wide distribution across scene area
  - Varying fall speeds and gentle horizontal drift
  - Particles recycled at seabed to maintain density
  - Simulates organic matter drifting down water column
  
- **Hydrothermal Vent Bubbles:** GPU-accelerated particle system:
  - Rising from vent source on seafloor
  - Buoyancy-driven upward acceleration
  - Lateral wobble using noise for realism
  - Particles fade at surface or lifetime end
  - Custom vertex/fragment shaders for efficient rendering
  - Submarine rises upon vent interaction
  
- **Sand Puff Interaction:** Click-spawned localized sand particle system:
  - User clicks seafloor to spawn sand puff
  - Particles ejected in hemisphere distribution with noise
  - Parabolic trajectory simulation (gravity)
  - Particles fall back to seabed with fadeout
  - Multiple puffs supported (max 12 concurrent)
  
- **Vent LOD:** Distance-based particle count reduction:
  - Threshold: 15m from camera
  - Switches to low-detail mode (fewer particles) when far
  - GUI label shows LOD status (ON/OFF)
  - Maintains visual quality while optimizing performance

*![Screenshot: Particle systems (marine snow, vent, sand puffs)](screenshots/8.png)*

---

### Additional Features and Improvements

#### Office Environment Setting
As a final enhancement, the underwater scene was integrated into an office environment context:
- Water ceiling effect added above tank
- Glass walls and enclosure geometry
- Maintains aquarium aesthetic while adding environmental context

#### Performance Optimizations
- **Instanced Rendering:** Coral branches merged into InstancedMesh groups reducing draw calls significantly
- **Texture Caching:** Single-load system prevents duplicate GPU texture uploads
- **Throttled Updates:** Caustics and expensive computations limited to fixed intervals (120ms for caustics)
- **Conditional Rendering:** Debug visualizations (BVH helpers, collision spheres) only rendered when enabled
- **LOD System:** Automatic detail reduction maintains high framerates

#### GUI Controls
Comprehensive lil-gui interface providing control over:
- Camera selection and animation pause/resume
- Object counts (rocks: 50, corals: 50, starfish: 15, fish: 150)
- Lighting parameters (ambient/directional/submarine lights)
- Material properties (wireframe mode, colors)
- LOD enable/disable and visualization
- BVH acceleration toggle and helper display
- Collision visualization
- Post-processing effects (DOF, shield, periscope)
- Particle system controls

#### Code Quality
- **Modular Architecture:** Each component in dedicated class file (MySubmarine, MyFlock, MyCoral, MyRock, MyVent, MyStarfish, etc.)
- **Clear Separation of Concerns:** Rendering, physics, animation, input handling isolated
- **Performance Monitoring:** Frame timing breakdown per system with configurable logging intervals
- **Reusable Systems:** Texture loader, BVH builder, collision manager designed for reuse
- **Comprehensive Comments:** Detailed inline documentation explaining implementation choices

---
## Issues/Problems

- (items describing unimplemented features, bugs, problems, etc.)
# SGI 2025/2026

## Group T01G06
| Name             | Number    | E-Mail             |
| ---------------- | --------- | ------------------ |
| Pedro Santos     | 202205900 | up202205900@up.pt  |
| Rodrigo de Sousa | 202205751 | up202205751@up.pt  |
| Rui Borges       | 202207475 | up202207475@up.pt  |

----

## Projects

### [PW1 - ThreeJS Basics](pw1)

- (items briefly describing main strong points)
- Scene
  - (Brief description of the created scene)
  - (relative link to the scene)

-----

### [PW2 - ...](pw2)
### Scene Overview
This project presents an interactive underwater aquarium / marine ecosystem featuring a rich collection of animated elements including fish flocks, corals, rocks, starfish, terrain, particles, and a user-controlled submarine. The implementation demonstrates advanced computer graphics techniques including procedural generation, animation systems, collision detection, custom shaders, and performance optimizations.

**Entry point:** [index.html](pw2/index.html)

---

### Cameras, Primitives, and Transformations

#### Implementation
- **Camera System:** Implemented multiple camera perspectives (free-fly, underwater view, fixed aquarium view) switchable through the 2D GUI interface.
- **Scene Graph Structure:** Created hierarchical organization with dedicated groups for terrain, rocks, corals, starfish, fish, and other elements.
- **Object3D Subclasses:** Developed custom classes for each element type (MyRock, MyCoral, MyStarfish, MyFish, MySubmarine, MyVent) as subclasses of THREE.Object3D.
- **Basic Geometry:** Initial implementation used primitive placeholders (spheres, cubes, cylinders) positioned across a procedurally generated seafloor.
- **Seafloor Terrain:** Created tessellated plane geometry with procedural sand texture, normal map, and displacement map for surface detail.
- **GUI Controls:** Added wireframe/fill mode toggle and camera switching controls.

*![Screenshot: Scene structure](pw2/screenshots/1.png)*

---

### BufferGeometry, LOD, L-Systems

#### Implementation
- **Custom Fish Geometry:** Geometry with custom BufferGeometry defining vertices and triangle connectivity. Parameterized constructor allows variation in body proportions, fin sizes, and colors. Added dorsal and belly fins as sub-objects for animation.
- **Stochastic L-Systems:** Implemented L-Systems with probabilities to generate varied coral structures. Each coral has 5-10 complexity levels with recursive branching.
- **Level of Detail (LOD):** Implemented distance-based LOD for both fish and corals:
  - Corals: Three LOD levels (High <10m, Mid 10-15m, Low >15m)
  - High (close) and Mid LODs use instanced meshes (`THREE.InstancedMesh`) to merge coral branches/leaves and reduce draw calls; Low LOD uses a simple low-poly cylinder
  - Fish: Distance-based geometry simplification
- **Scene Graph Improvements:** Refined parent/child relationships for efficient hierarchy management and updates.

*![Screenshot: Custom geometry and LOD](pw2/screenshots/2.png)*

---

### Animation

#### Implementation
- **Fish Skeletal Animation:** Implemented simple skeleton system with 2-3 bone segments forming the fish spine. Each vertex has associated weights for bone influence, enabling realistic body bending.
- **Bone Animation:** Periodic left-right movement of front and back joints creates swimming motion with body deformation.
- **Keyframe Animation:** Leader fish follows a predefined circular path using keyframe interpolation for smooth movement.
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
  - **Follow Leader** fish compute a weight towards the Leader fish (Bigger fishes).
  
- **UI Controls:** Added GUI controls for flocking parameters (separation distance, alignment weight, cohesion weight, avoidance strength) and camera view selection.

*![Screenshot: Submarine control and fish flocking](pw2/screenshots/3.png)*

---

### Indexing Techniques, Intersection and Collision Detection

#### Implementation
- **BVH Integration:** Integrated three-mesh-bvh library (https://github.com/gkjohnson/three-mesh-bvh) for efficient spatial indexing:
  - Implemented SAH (Surface Area Heuristic) strategy for optimal tree construction
  - Per-mesh BVH options based on triangle count
  - Applied to all collidable geometry: submarine, corals, rocks, seafloor, TVs
  
- **Acceleration Toggle:** GUI control switches between BVH-accelerated and brute-force implementations for performance comparison.

- **Proximity Queries:** BVH accelerates flocking neighbor identification:
  - Each flock builds a lightweight per-flock BVH (each boid represented as a tiny triangle) and issues localized shapecast/closest-point queries to collect nearby boids and nearby obstacles/submarine
  - This replaces O(n^2) neighbor checks with fast spatial queries limited to nearby BVH nodes, greatly reducing per-frame cost
  - Perception radius can be adjusted via GUI
  
  
- **Collision Detection:** BVH-accelerated submarine collisions using a merged static collider (built via `StaticGeometryGenerator`) and a capsule-shaped submarine approximation. Collisions are resolved with BVH shapecast (penetration correction and velocity adjustment). A wireframe collider and `MeshBVHHelper` are available for debugging.

*![Screenshot: BVH visualization and collision detection](pw2/screenshots/4.png)*

---

### Advanced Textures

#### Implementation
- **Texture Application:** Applied textures to multiple objects:
  - Seafloor: Sand albedo, normal, displacement maps
  - Corals: Uses a shader material with Perlin noise for color variation using fragment shader and distortion in vertex shader
  - Fish: Scale texture with Perlin noise pattern in fragment shader for color variation
  - Submarine: Hull texturing
  - Starfish: Coral texture reused
  
- **Bump Mapping:** Applied bump map to rocks to simulate fine surface irregularities (grooves, cracks) without additional geometry.

- **Displacement Mapping:** Used on tessellated seafloor (160×160 segments) to enhance surface detail and realism with actual geometric displacement.

- **MIPMAPs:** Enabled mipmapping on all textures to optimize rendering at various distances and prevent aliasing artifacts (shimmering/flickering).

- **Anisotropic Filtering:** Configured maximum anisotropy on textures viewed at steep angles (seafloor, corals) to improve visual quality.

- **Video Texture:** Implemented looping video playback (sea.mp4) on two retro diving-helmet TV objects using THREE.VideoTexture with proper color space handling (SRGB).

- **Perlin Noise Shader:** Created GLSL shader generating Perlin noise applied to corals and fish for natural, non-repeating color variation and subtle distortion effects.

- **Texture Optimization:** All textures sized appropriately (128×128 to 1024×1024) with texture caching system to prevent duplicate GPU uploads.

*![Screenshot: Advanced texturing on corals](pw2/screenshots/5.png)*

*![Screenshot: Unique fish textures with Perlin noise](pw2/screenshots/5b.png)*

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

*![Screenshot: Lighting and dynamic shadows](pw2/screenshots/6.png)*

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

*![Screenshot: Periscope HUD with all effects](pw2/screenshots/7.png)*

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

*![Screenshot: Particle systems (marine snow, vent, sand puffs)](pw2/screenshots/8.png)*

---

### Additional Features and Improvements

#### Office Environment Setting
As a final enhancement, the underwater scene was integrated into an office environment context:
- Glass walls and enclosure geometry
- Maintains aquarium aesthetic while adding environmental context
- Skysphere with office

![Screenshot: Aquarium in office environment](pw2/screenshots/9.png)

#### Thermal Vents Interaction
When the submarine passes on top of thermal vents it is elevated to the top of the vent to simulate the effect of rising hot water currents.

#### Water shader
To make the scene more realistic, a water shader was implemented on top of the aquarium with waves and light refraction effects.

*![Screenshot: Aquarium with water shader](pw2/screenshots/10.png)*

#### Bubble Trails
Bubble trails were added to the submarine's movement to enhance the underwater effect. Bubbles are emitted from the rear of the submarine as it moves, simulating air release.
- It uses a vertex and fragment shader to create a bubble-like appearance, computed from the initial velocity vector of the submarine.

*![Screenshot: Submarine bubble trails](pw2/screenshots/11.png)*

#### GUI Controls
Comprehensive lil-gui interface providing control over:
- Camera selection and animation pause/resume
- Object counts rocks and corals)
- Lighting parameters (ambient/directional/submarine lights)
- Material properties (wireframe mode, colors)
- Flocking counters and behavior weights
- LOD enable/disable and visualization
- BVH acceleration toggle and helper display
- Collision visualization
- Post-processing effects (DOF, shield, periscope)
- Particle system controls

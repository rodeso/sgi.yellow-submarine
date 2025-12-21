import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast, MeshBVHHelper, SAH } from '../lib/three-mesh-bvh/index.module.js';
import { MyRock } from './MyRock.js';
// import { MyBubble } from './MyBubble.js'; // bubbles disabled
import { MyCoral } from './MyCoral.js';
import { MySubmarine } from './MySubmarine.js';
import { MyFlock } from './MyFlock.js';
import { MyStarfish } from './MyStarfish.js';
import { MyTv } from './MyTv.js';
import { MyVent } from './MyVent.js';
import { MySandPuff } from './MySandPuff.js';
import { MyMarineSnow } from './MyMarineSnow.js';

/**
 *  This class contains the contents of our application
 */
class MyContents  {

    /**
       constructs the object
       @param {MyApp} app The application object
    */ 
    constructor(app) {
        this.app = app
    this.wireframe = false
    // Enable BVH acceleration and collisions by default
    this.enableBVH = false;
    this.showBVHHelper = false;
    this.enableCollisions = false;

        // obstacle list for simple collision detection
        this._obstacles = [];
        

        // Scene graph groups for organization
        this.terrainGroup = new THREE.Group();
        this.rocksGroup = new THREE.Group();
        this.coralsGroup = new THREE.Group();
        this.starfishGroup = new THREE.Group();
        this.fishGroup = new THREE.Group();
        this.bubblesGroup = new THREE.Group();
        this.ventsGroup = new THREE.Group();
        this.sandPuffs = [];
        this.maxSandPuffs = 12;

        // Bubble LOD settings
        this.bubbleLODDistance = 15.0;
        this.bubbleLODEnabled = true;
        this.bubbleLODStatus = 'OFF';

        // Marine snow
        this.marineSnow = null;

        // logging throttle for debug output (seconds)
        this._logTimer = 0;
        this._logInterval = 0.5;
        // track real time for logging so logs can appear even when animations are paused
        this._lastLogTime = (typeof performance !== 'undefined') ? performance.now() : Date.now();
        this._perfSamples = {
            frame: 0,
            flock: 0,
            coral: 0,
            vent: 0,
            marineSnow: 0,
            submarine: 0,
            submarineCollision: 0,
            instancedCoral: 0,
            total: 0
        };

        // clock for per-frame delta used by bubbles / animated objects
        this._clock = new THREE.Clock(); 

        // Raycaster and selection
        this.raycaster = new THREE.Raycaster();
        this.pointer = new THREE.Vector2();
        this._selected = null;
        // storage for BVH helpers (mesh.uuid -> { mesh, helper })
        this._bvhHelpers = new Map();
    // BVH build options (smaller leaves -> more detailed boxes)
    // Use a balanced maxLeafTris. 10-20 is usually a good sweet spot for performance vs memory.
    // SAH (Surface Area Heuristic) produces a much more optimized tree for queries.
    this.bvhOptions = { maxLeafTris: 15, strategy: SAH };
        
        // Helper: choose BVH build options per-mesh based on triangle count.
        // For many tiny meshes (rivets, small rocks), use larger leaf tris to reduce BVH node count.
        // For large, detailed meshes (terrain), use moderate leaf sizes for fast queries.
        this._getBVHOptionsForMesh = (mesh) => {
            try {
                if (!mesh || !mesh.geometry) return this.bvhOptions;
                const geom = mesh.geometry;
                const posAttr = geom.getAttribute && geom.getAttribute('position');
                let triCount = 0;
                if (geom.index && geom.index.count) triCount = geom.index.count / 3;
                else if (posAttr) triCount = posAttr.count / 3;
                else triCount = 0;

                // Heuristics (tuneable): 
                if (triCount > 0 && triCount < 200) return { maxLeafTris: 64, strategy: SAH };
                if (triCount >= 200 && triCount < 1000) return { maxLeafTris: 32, strategy: SAH };
                return { maxLeafTris: 15, strategy: SAH };
            } catch (e) {
                return this.bvhOptions;
            }
        };
        this._lastCollisionLog = 0;

        // Collision sphere visualization
        this.showCollisionSphere = false;
        this._collisionSphereHelper = null;
        this._obstacleHelpers = new Map(); // Map of obstacle mesh uuid -> helper sphere
        this._tmpVec = new THREE.Vector3();
        this._tmpVec2 = new THREE.Vector3();
        this._tmpVec3 = new THREE.Vector3();
        this._tmpMat = new THREE.Matrix4();
        this._subWorldVertices = []; // Reusable array for collision vertices

        // multiple bubbles (disabled)
        // this.bubblePool = [];           // array of MyBubble instances
        // this.maxBubbles = 20;          // pool size
        // this.initialBubbles = 10;       // spawn at init
        // this.spawnInterval = 0.25;     // seconds between spawns (if using incremental spawning)
        // this._spawnTimer = 0;

        // multiple fish
        this.fishPool = [];
        this.maxFish = 200;          // pool size
        this.initialFish = 5;       // spawn at init
        this.spawnFishInterval = 0.25;     // seconds between spawns (if using incremental spawning)

        this.coralPool = [];
        this.maxCorals = 60;

        this.starfishPool = [];
        this.maxStarfish = 60; // pool cap (we'll spawn 5 initially)

        this.rockPool = [];
        this.maxRocks = 60;  // current rock count

        // bubble holder (disabled)
        // this.bubble = null

        // submarine
        this.submarine = null

        // Keyboard state
        this.keysPressed = {};
        
        // Bind keyboard handlers
        this._handleKeyDown = this._handleKeyDown.bind(this);
        this._handleKeyUp = this._handleKeyUp.bind(this);
        
        // Add keyboard listeners
        document.addEventListener('keydown', this._handleKeyDown);
        document.addEventListener('keyup', this._handleKeyUp);        


        // texture loader and small texture cache
        this._textureLoader = new THREE.TextureLoader();
        this._textureCache = new Map();

        // helper to load textures once and reuse (avoids duplicate THREE.Texture objects for same URL)
        this._loadTextureCached = (url) => {
            if (!url) return null;
            if (this._textureCache.has(url)) return this._textureCache.get(url);
            try {
                const t = this._textureLoader.load(url);
                this._textureCache.set(url, t);
                return t;
            } catch (e) {
                return null;
            }
        };

        // load small textures (expected 128..1024 sizes) using cache
        this.coralTexture = this._loadTextureCached('textures/coral.png');
        this.scalesTexture = this._loadTextureCached('textures/scales.png');

        // seafloor textures (sand) - procedurally generated
        // Reduce sand texture resolution to improve GPU memory and performance
        // 1024 provides a good balance between quality and cost on most hardware
        this.sandTexture = this._generateSandTexture(512, 512);
        this.sandNormal = this._generateSandNormal(512, 512);
        this.sandDisplacement = this._generateSandDisplacement(512, 512);
        this.sandTexture.wrapS = THREE.RepeatWrapping;
        this.sandTexture.wrapT = THREE.RepeatWrapping;
        this.sandTexture.repeat.set(48, 48);
        this.sandNormal.wrapS = THREE.RepeatWrapping;
        this.sandNormal.wrapT = THREE.RepeatWrapping;
        this.sandNormal.repeat.set(48, 48);
        this.sandDisplacement.wrapS = THREE.RepeatWrapping;
        this.sandDisplacement.wrapT = THREE.RepeatWrapping;
        this.sandDisplacement.repeat.set(12, 12);

        // Ensure procedural canvas textures do not create mipmaps (avoids extra GPU memory & textures)
        try {
            if (this.sandTexture) { this.sandTexture.generateMipmaps = false; this.sandTexture.minFilter = THREE.LinearFilter; this.sandTexture.magFilter = THREE.LinearFilter; }
            if (this.sandNormal) { this.sandNormal.generateMipmaps = false; this.sandNormal.minFilter = THREE.LinearFilter; this.sandNormal.magFilter = THREE.LinearFilter; }
            if (this.sandDisplacement) { this.sandDisplacement.generateMipmaps = false; this.sandDisplacement.minFilter = THREE.LinearFilter; this.sandDisplacement.magFilter = THREE.LinearFilter; }
        } catch (e) {}

        // Video texture for TV only (sea.mp4)
        this.tvVideoElement = document.createElement('video');
        this.tvVideoElement.src = 'textures/sea.mp4';
        this.tvVideoElement.crossOrigin = 'anonymous';
        this.tvVideoElement.loop = true;
        this.tvVideoElement.muted = true;
        this.tvVideoElement.playsInline = true;
        this.tvVideoElement.autoplay = true;
        // Delay VideoTexture creation until metadata is loaded so we don't create a 0x0 GPU texture
        this.tvVideoTexture = null;
        this.tvVideoElement.addEventListener('loadedmetadata', () => {
            try {
                this.tvVideoTexture = new THREE.VideoTexture(this.tvVideoElement);
                this.tvVideoTexture.minFilter = THREE.LinearFilter;
                this.tvVideoTexture.magFilter = THREE.LinearFilter;
                this.tvVideoTexture.format = THREE.RGBAFormat;
                this.tvVideoTexture.colorSpace = THREE.SRGBColorSpace;
                try { this.tvVideoTexture.generateMipmaps = false; } catch (e) {}
                
                // If TVs are already created, apply texture immediately
                if (this.tv) this.tv.setVideoTexture(this.tvVideoTexture);
                if (this.tv2) this.tv2.setVideoTexture(this.tvVideoTexture);
                
                // Ensure video plays
                this.tvVideoElement.play().catch(e => console.warn("Video autoplay blocked:", e));
            } catch (e) {
                console.error("Error creating video texture:", e);
            }
        });


    // caustics generation removed (not used)


        

        // plane related attributes (seafloor)
    // Make the seafloor a bit more yellow / warm by default
    this.diffusePlaneColor = "#e0c08a"  // Warmer yellow-sand
    this.specularPlaneColor = "#8f7a55"  // Slightly warmer specular
    this.planeShininess = 20  // low shine for sand

        this.planeMaterial = new THREE.MeshStandardMaterial( {
            color: this.diffusePlaneColor,
            map: this.sandTexture,
            normalMap: this.sandNormal,
            normalScale: new THREE.Vector2(0.5, 0.5),
            displacementMap: this.sandDisplacement,
            // Increased default displacement so the seafloor has more visible relief
            displacementScale: 0.6,
            displacementBias: -0.5 * 0.6, // center displacement so scaling doesn't shift the floor up
            roughness: 0.85,
            metalness: 0.0,
            side: THREE.DoubleSide
        } );

    }

    _syncCoralInstancedTransforms() {
        if (!this._coralInstancedGroups) return;
        if (!this.app || !this.app.camera) return;

        const dummyMat = new THREE.Matrix4();
        const camPos = this.app.camera.position;
        const tmpPos = new THREE.Vector3();
        const tmpScale = new THREE.Vector3();
        const tmpQuat = new THREE.Quaternion();

        for (const group of this._coralInstancedGroups) {
            const { mesh, mapping } = group;
            let needsUpdate = false;

            for (const entry of mapping) {
                const { coral, start, count, localMatrices } = entry;
                
                coral.updateMatrixWorld(); 
                const coralMatrix = coral.matrixWorld;
                
                // Check distance for LOD logic
                coral.getWorldPosition(tmpPos);
                const dist = tmpPos.distanceTo(camPos);
                
                // Show instanced mesh ONLY in the Mid range [10, 15)
                // (Matches MyCoral.js LOD levels: 0->High, 10->Mid, 15->Low)
                const visible = (dist >= 10.0 && dist < 15.0);

                if (visible) {
                    for (let i = 0; i < count; i++) {
                        // World = CoralWorld * Local
                        dummyMat.copy(localMatrices[i]).premultiply(coralMatrix);
                        mesh.setMatrixAt(start + i, dummyMat);
                    }
                } else {
                    // Hide by scaling to zero
                    for (let i = 0; i < count; i++) {
                        // We must preserve position for bounding box reasons? 
                        // No, just scale to 0 at the coral's position.
                        coralMatrix.decompose(tmpPos, tmpQuat, tmpScale);
                        tmpScale.setScalar(0);
                        dummyMat.compose(tmpPos, tmpQuat, tmpScale);
                        mesh.setMatrixAt(start + i, dummyMat);
                    }
                }
                needsUpdate = true;
            }

            if (needsUpdate) {
                mesh.instanceMatrix.needsUpdate = true;
            }
        }
    }

    /**
     * Merge mid-detail coral LOD meshes into InstancedMesh groups grouped by material key.
     * This reduces draw calls for the mid LOD (branches) while leaving full-detail
     * LODs untouched.
     */
    _mergeCoralLODs() {
        if (!this.coralsGroup) return;

        // We will merge the "Mid" LOD (index 1) from all corals into a single InstancedMesh per texture.
        // This preserves the unique structure of each coral (by copying its branch instances)
        // but draws them all in one go.

        const groups = new Map(); // key: textureUUID -> { texture, entries: [] }

        this.coralsGroup.updateMatrixWorld(true);

        for (const coral of this.coralsGroup.children) {
            if (!coral || !coral.lod) continue;
            
            // Target LOD 1 (Mid) - index 1
            // If not available, fallback to 0
            let lodLevel = coral.lod.children[1];
            if (!lodLevel) lodLevel = coral.lod.children[0];
            if (!lodLevel) continue;

            // Find the inner InstancedMesh (branches)
            let branchMesh = null;
            lodLevel.traverse(child => {
                if (child.isInstancedMesh && child.name === 'branches') {
                    branchMesh = child;
                }
            });

            if (!branchMesh) continue;

            // Key by texture (or 'no-texture')
            const mat = branchMesh.material;
            const tex = mat.map;
            const key = tex ? tex.uuid : 'no-tex';

            if (!groups.has(key)) {
                groups.set(key, { 
                    texture: tex, 
                    baseMaterial: mat,
                    baseGeometry: branchMesh.geometry, // Assume all use same cylinder geo
                    totalInstances: 0,
                    coralEntries: [] 
                });
            }

            const group = groups.get(key);
            group.totalInstances += branchMesh.count;
            group.coralEntries.push({
                coral: coral,
                branchMesh: branchMesh,
                count: branchMesh.count
            });

            // Replace the original LOD level 1 (Mid) with an empty group
            // so the original LOD system renders "nothing" in the [10, 15) range.
            // Our InstancedMesh will fill this gap.
            // Note: LOD.levels is sorted by distance. We assume index 1 is the one at distance 10.
            if (coral.lod.levels && coral.lod.levels.length > 1) {
                // Find the level with distance ~10
                const levelIndex = coral.lod.levels.findIndex(l => Math.abs(l.distance - 10) < 0.1);
                if (levelIndex >= 0) {
                    const originalObj = coral.lod.levels[levelIndex].object;
                    coral.lod.remove(originalObj);
                    coral.lod.addLevel(new THREE.Group(), 10);
                }
            }
            
            // Ensure LOD is visible so it handles High (<10) and Low (>15) levels
            coral.lod.visible = true; 
        }

        this._coralInstancedGroups = [];

        for (const [key, group] of groups) {
            // Create the mega InstancedMesh
            // Clone material to enable vertex colors (for instance color)
            const newMat = group.baseMaterial.clone();
            newMat.color.setHex(0xffffff); // Ensure base color is white so instance colors work correctly
            
            const megaMesh = new THREE.InstancedMesh(
                group.baseGeometry,
                newMat,
                group.totalInstances
            );
            megaMesh.name = 'CoralMegaInstanced_' + key;
            megaMesh.castShadow = true;
            megaMesh.receiveShadow = true;
            megaMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

            let currentIndex = 0;
            const mapping = []; // { coral, start, count, localMatrices }

            const dummyObj = new THREE.Object3D();

            for (const entry of group.coralEntries) {
                const { coral, branchMesh, count } = entry;
                
                const branchLocalMatrices = [];
                
                for (let i = 0; i < count; i++) {
                    branchMesh.getMatrixAt(i, dummyObj.matrix);
                    branchLocalMatrices.push(dummyObj.matrix.clone());
                    
                    // For initialization:
                    const worldMat = dummyObj.matrix.clone().premultiply(coral.matrixWorld);
                    megaMesh.setMatrixAt(currentIndex + i, worldMat);
                    
                    megaMesh.setColorAt(currentIndex + i, branchMesh.material.color);
                }

                mapping.push({
                    coral: coral,
                    start: currentIndex,
                    count: count,
                    localMatrices: branchLocalMatrices
                });

                currentIndex += count;
            }

            megaMesh.instanceMatrix.needsUpdate = true;
            if (megaMesh.instanceColor) megaMesh.instanceColor.needsUpdate = true;

            if (this.app && this.app.scene) this.app.scene.add(megaMesh);
            else this.coralsGroup.add(megaMesh);

            this._coralInstancedGroups.push({
                mesh: megaMesh,
                mapping: mapping
            });
            // Remove original per-coral mid-detail instanced meshes so they don't render
            try {
                for (const entry of group.coralEntries) {
                    const bm = entry.branchMesh;
                    if (bm && bm.parent) {
                        try { bm.parent.remove(bm); } catch (e) { /* ignore */ }
                    }
                }
            } catch (e) { /* ignore cleanup errors */ }
        }
    }
    /**
     * initializes the contents
     */
    init() {

        // add an ambient light
        const ambientLight = new THREE.AmbientLight(0x2d4b96, 0.3); // white ambient, 60% intensity
        ambientLight.visible = true;
        this.app.scene.add(ambientLight);

        // strong directional "sun" light to create daytime feel with shadows
        this.sunLight = new THREE.DirectionalLight(0x2d4b96, 15); // stronger than default
        this.sunLight.position.set(10, 20, 10);
        this.sunLight.target.position.set(0, 0, 0);
        this.sunLight.castShadow = true;
        // configure shadow map for reasonable quality
        this.sunLight.shadow.mapSize.width = 2048;
        this.sunLight.shadow.mapSize.height = 2048;
        const d = 15;
        this.sunLight.shadow.camera.left = -d;
        this.sunLight.shadow.camera.right = d;
        this.sunLight.shadow.camera.top = d;
        this.sunLight.shadow.camera.bottom = -d;
        this.sunLight.shadow.camera.near = 1;
        this.sunLight.shadow.camera.far = 100;
        this.sunLight.visible = true;
        // add to scene (target is already set above)
        this.app.scene.add(this.sunLight);
        this.app.scene.add(this.sunLight.target);


    // Create a Plane Mesh with basic material (floor/background)
    // add sufficient segments so displacement/normal details can bend the mesh locally
    // reduce plane tessellation to lower triangle count while keeping reasonable displacement detail
    // lowered from 160x160 -> 40x40 to improve performance
    let plane = new THREE.PlaneGeometry( 20, 20, 20, 20 );
        this.planeMesh = new THREE.Mesh( plane, this.planeMaterial );
        this.planeMesh.rotation.x = -Math.PI / 2;
        this.planeMesh.position.y = -0;
        this.planeMesh.receiveShadow = true;
        this.sandPuffFloorY = this.planeMesh.position.y;

        // expose ground reference for GUI controls
        this.ground = this.planeMesh;

        // add plane to terrain group so it's organized
        this.terrainGroup.add(this.planeMesh);
        
        // Force BVH generation for the plane immediately so it's ready for collisions
        // (Even if global BVH is off, we want the floor to be solid)
        try {
            const opts = this._getBVHOptionsForMesh(this.planeMesh) || this.bvhOptions;
            this.planeMesh.geometry.boundsTree = new MeshBVH(this.planeMesh.geometry, opts);
        } catch (e) {
            console.warn("Failed to build BVH for plane:", e);
        }
        
        this.app.scene.add(this.terrainGroup);

        // add starfish group to scene
        this.app.scene.add(this.starfishGroup);

        // add other groups to scene
        this.app.scene.add(this.rocksGroup);
        this.app.scene.add(this.coralsGroup);
        this.app.scene.add(this.fishGroup);
        // this.app.scene.add(this.bubblesGroup); // bubbles disabled
        this.app.scene.add(this.ventsGroup);

        // spawn many small rocks scattered around the scene
        for (let i = 0; i < this.maxRocks; ++i) {
            this.spawnRandomRock();
        }

        for (let i = 0; i < this.maxCorals; ++i) {
            this.spawnRandomCoral();
        }

        // Merge distant coral LODs into InstancedMeshes to reduce draw calls
        try {
            this._mergeCoralLODs();
        } catch (e) { /* non-fatal */ }


        // spawn 15 starfish randomly using tessellated textured geometry
        for (let i = 0; i < 15; ++i) this.spawnRandomStarfish();

        // Intentionally do NOT apply the Perlin-noise shader to any corals at startup.
        // The previous behavior applied the shader only to the first coral; earlier
        // this was temporarily changed to apply to all corals. The user requested the
        // opposite (no automatic shader application), so we leave corals with their
        // default materials and allow explicit runtime/manual application instead.

        // bubbles disabled: skip initial bubble spawn
        // for (let i = 0; i < this.initialBubbles; ++i) {
        //     this.spawnRandomBubble();
        // }

        // Create a flock using MyFlock which will manage fish movement and animation.
    this.flock = new MyFlock({ app: this.app, count: this.maxFish, center: new THREE.Vector3(0, 1.2, 0), spawnRadius: 15.0, scalesTexture: this.scalesTexture });
        this.fishGroup.add(this.flock.group);

        // Add a hydrothermal vent (GPU particles)
    // keep vents on the plane area (plane size 20 -> range +/-10)
    const ventPos = new THREE.Vector3((Math.random() * 2 - 1) * 9.0, 0.0, (Math.random() * 2 - 1) * 9.0);
        this.hydroVent = new MyVent({ count: 25000, radius: 0.35, height: 5.0, position: ventPos });
        // build an agglomerate of rocks as the vent base
        const clusterCount = THREE.MathUtils.randInt(5, 12);
        for (let i = 0; i < clusterCount; i++) {
            const offsetR = THREE.MathUtils.randFloat(0.2, 0.8);
            const offsetA = Math.random() * Math.PI * 2;
            const ox = Math.cos(offsetA) * offsetR;
            const oz = Math.sin(offsetA) * offsetR;
            const size = THREE.MathUtils.randFloat(0.35, 0.75);
            const rock = new MyRock({ size: size, detail: 1 });
            rock.position.set(ventPos.x + ox, 0.0, ventPos.z + oz);
            rock.rotation.y = Math.random() * Math.PI * 2;
            rock.traverse((child)=>{ if(child.isMesh){ child.castShadow = true; child.receiveShadow = true; } });
            this.rocksGroup.add(rock);
        }
        this.ventsGroup.add(this.hydroVent);

                // Enable accelerated raycasting on Mesh objects (uses MeshBVH)
                try {
                    THREE.Mesh.prototype.raycast = acceleratedRaycast;
                } catch (e) {
                    // ignore if not available
                }

                // install pointer event for picking (selection)
                const canvas = this.app && this.app.renderer ? this.app.renderer.domElement : null;
                if (canvas) {
                    canvas.addEventListener('pointerdown', this._onPointerDown.bind(this));
                }

        // Create and add submarine
        this.submarine = new MySubmarine();
        this.submarine.app = this.app;
        // Enable shadows on all submarine meshes
        this.submarine.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });
        this.app.scene.add(this.submarine);

        // Add marine snow (slow-falling organic particles)
        this.marineSnow = new MyMarineSnow({ 
            scene: this.app.scene,
            areaSize: 20,
            height: 12,
            floorY: 0,
            count: 800
        });

        // Create two retro diving-helmet TVs with video texture at non-overlapping positions
    const tvPlaced = [];
    // Restrict TV placement to the plane area (use range 10 to match 20x20 plane)
    const tvPos1 = this._findFreeTVPosition(8, 1.8, 50, tvPlaced);
        tvPlaced.push(tvPos1.clone());
        this.tv = new MyTv({ scale: 1.0 });
        this.tv.position.copy(tvPos1);
        this.tv.rotation.y = Math.random() * Math.PI * 2;
        // Enable shadows on all TV meshes
        this.tv.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });
        this.app.scene.add(this.tv);
        
        // Second TV at random position
    const tvPos2 = this._findFreeTVPosition(10, 1.8, 50, tvPlaced);
        this.tv2 = new MyTv({ scale: 1.0 });
        this.tv2.position.copy(tvPos2);
        this.tv2.rotation.y = Math.random() * Math.PI * 2;
        // Enable shadows on all TV meshes
        this.tv2.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });
        this.app.scene.add(this.tv2);
        
        // Apply sea.mp4 to both TV screens
        if (this.tv && this.tvVideoTexture) {
            this.tv.setVideoTexture(this.tvVideoTexture);
        }
        if (this.tv2 && this.tvVideoTexture) {
            this.tv2.setVideoTexture(this.tvVideoTexture);
        }
 
        // register submarine as a danger target so flock will avoid it
        if (this.flock) this.flock.addAvoidTarget(this.submarine, 4.0, 4.0);

        // Build initial obstacle list (corals, rocks, submarine)
        this.buildObstacleList();

        // Build BVH for static geometries (submarine, corals and rocks) so picking is accelerated
            try {
                if (this.submarine) {
                    this.submarine.traverse(obj => {
                        if (obj.isMesh && obj.geometry && !obj.geometry.boundsTree) {
                            try {
                                const opts = this._getBVHOptionsForMesh(obj) || this.bvhOptions;
                                obj.geometry.boundsTree = new MeshBVH(obj.geometry, opts);
                            } catch (e) { /* ignore */ }
                        }
                    });
                }
                this.coralsGroup.traverse(obj => {
                    if (obj.isMesh && obj.geometry && !obj.geometry.boundsTree) {
                        try {
                            const opts = this._getBVHOptionsForMesh(obj) || this.bvhOptions;
                            obj.geometry.boundsTree = new MeshBVH(obj.geometry, opts);
                        } catch (e) { /* ignore */ }
                    }
                });
                this.rocksGroup.traverse(obj => {
                    if (obj.isMesh && obj.geometry && !obj.geometry.boundsTree) {
                        try {
                            const opts = this._getBVHOptionsForMesh(obj) || this.bvhOptions;
                            obj.geometry.boundsTree = new MeshBVH(obj.geometry, opts);
                        } catch (e) { /* ignore */ }
                    }   
                });
            // Generate BVH for TVs
            if (this.tv) {
                this.tv.traverse(obj => {
                    if (obj.isMesh && obj.geometry && !obj.geometry.boundsTree) {
                        try {
                            const opts = this._getBVHOptionsForMesh(obj) || this.bvhOptions;
                            obj.geometry.boundsTree = new MeshBVH(obj.geometry, opts);
                        } catch (e) { /* ignore */ }
                    }
                });
            }
            if (this.tv2) {
                this.tv2.traverse(obj => {
                    if (obj.isMesh && obj.geometry && !obj.geometry.boundsTree) {
                        try {
                            const opts = this._getBVHOptionsForMesh(obj) || this.bvhOptions;
                            obj.geometry.boundsTree = new MeshBVH(obj.geometry, opts);
                        } catch (e) { /* ignore */ }
                    }
                });
            }
        } catch (e) { /* ignore */ }

        // Configure texture filtering / anisotropy now that renderer exists
        try {
            const renderer = this.app && this.app.renderer;
            const maxAniso = renderer && renderer.capabilities ? renderer.capabilities.getMaxAnisotropy() : 1;
            if (this.coralTexture) { this.coralTexture.anisotropy = maxAniso; this.coralTexture.minFilter = THREE.LinearMipMapLinearFilter; this.coralTexture.generateMipmaps = true; }
            if (this.scalesTexture) { this.scalesTexture.anisotropy = maxAniso; this.scalesTexture.minFilter = THREE.LinearMipMapLinearFilter; this.scalesTexture.generateMipmaps = true; }
            // Keep procedural sand textures using single-level sampling (no mipmaps) to avoid extra GPU textures
            if (this.sandTexture) { this.sandTexture.anisotropy = maxAniso; this.sandTexture.minFilter = THREE.LinearFilter; this.sandTexture.generateMipmaps = false; }
            if (this.sandNormal) { this.sandNormal.anisotropy = maxAniso; this.sandNormal.minFilter = THREE.LinearFilter; this.sandNormal.generateMipmaps = false; }
            if (this.sandDisplacement) { this.sandDisplacement.anisotropy = maxAniso; this.sandDisplacement.minFilter = THREE.LinearFilter; this.sandDisplacement.generateMipmaps = false; }
            if (this.tvVideoTexture) { try { this.tvVideoTexture.anisotropy = Math.min(4, maxAniso); this.tvVideoTexture.generateMipmaps = false; } catch (e) {} }
            // Apply anisotropy to rock textures in the scene
            this.rocksGroup.traverse((obj) => {
                if (obj.isMesh && obj.material) {
                    if (obj.material.map) { obj.material.map.anisotropy = maxAniso; }
                    if (obj.material.bumpMap) { obj.material.bumpMap.anisotropy = maxAniso; }
                }
            });
        } catch (e) { /* ignore */ }
    }

    // Build list of obstacle simple bounding spheres from scene groups
    buildObstacleList() {
        this._obstacles.length = 0;
        const addMesh = (obj) => {
            if (!obj || !obj.isMesh) return;
            const geom = obj.geometry;
            if (!geom) return;
            if (!geom.boundingSphere) geom.computeBoundingSphere();
            const bs = geom.boundingSphere.clone();
            // account for object scale
            const scale = new THREE.Vector3();
            obj.getWorldScale(scale);
            const maxScale = Math.max(scale.x, scale.y, scale.z);
            const radius = (bs ? bs.radius : 0.5) * maxScale;
            const center = new THREE.Vector3();
            obj.getWorldPosition(center);
            this._obstacles.push({ obj, center, radius });
        };
        // add corals and rocks
        this.coralsGroup.traverse(addMesh);
        this.rocksGroup.traverse(addMesh);
        // submarine root mesh(s)
        if (this.submarine) this.submarine.traverse(addMesh);
    }

    // Update obstacle world positions (call each frame before collision queries)
    _updateObstacles() {
        for (const o of this._obstacles) {
            if (!o.obj) continue;
            o.obj.getWorldPosition(o.center);
            // update radius if scale changed
            const scale = new THREE.Vector3();
            o.obj.getWorldScale(scale);
            const maxScale = Math.max(scale.x, scale.y, scale.z);
            if (o.obj.geometry && o.obj.geometry.boundingSphere) {
                o.radius = o.obj.geometry.boundingSphere.radius * maxScale;
            }
        }
    }

    // Return obstacle entries near given point within distance (simple sphere test)
    getObstaclesNear(point, distance) {
        const res = [];
        for (const o of this._obstacles) {
            const d = o.center.distanceTo(point);
            if (d <= (o.radius + distance)) res.push(o);
        }
        return res;
    }

    // Return collisions detected against BVH-indexed meshes.
    // For each mesh that has a boundsTree, shapecast its BVH and test triangles
    // close to `point` within `radius`. Returns array of { mesh, triangleIndex, closest, distance, penetration, normal }
    // optional `candidates` is an array of Mesh objects to limit shapecast work
    getBVHCollisions(point, radius, candidates = null) {
        const collisions = [];
        if (!point || radius <= 0) return collisions;

        const triA = new THREE.Vector3();
        const triB = new THREE.Vector3();
        const triC = new THREE.Vector3();
        const closest = new THREE.Vector3();

        // choose iteration set: provided candidates (fast-path) or all stored BVH helpers
        const iterMeshes = [];
        if (Array.isArray(candidates) && candidates.length > 0) {
            for (const m of candidates) {
                if (m && m.isMesh) iterMeshes.push(m);
            }
        } else {
            for (const entry of this._bvhHelpers.values()) {
                if (!entry || !entry.mesh) continue;
                iterMeshes.push(entry.mesh);
            }
        }
        for (const mesh of iterMeshes) {
            const geom = mesh.geometry;
            if (!geom || !geom.boundsTree) continue;
            const posAttr = geom.getAttribute('position');
            const index = geom.index;
            // shapecast through this mesh's BVH
            try {
                geom.boundsTree.shapecast({
                    intersectsBounds: box => box.distanceToPoint(point) <= radius,
                    intersectsTriangle: (tri, triangleIndex) => {
                        // compute triangle vertex positions robustly from geometry
                        let i0, i1, i2;
                        if (index && index.array) {
                            const ia = index.array[triangleIndex * 3 + 0];
                            const ib = index.array[triangleIndex * 3 + 1];
                            const ic = index.array[triangleIndex * 3 + 2];
                            i0 = ia; i1 = ib; i2 = ic;
                        } else {
                            i0 = triangleIndex * 3 + 0;
                            i1 = triangleIndex * 3 + 1;
                            i2 = triangleIndex * 3 + 2;
                        }
                        triA.set(posAttr.getX(i0), posAttr.getY(i0), posAttr.getZ(i0));
                        triB.set(posAttr.getX(i1), posAttr.getY(i1), posAttr.getZ(i1));
                        triC.set(posAttr.getX(i2), posAttr.getY(i2), posAttr.getZ(i2));
                        // transform triangle verts to world space
                        mesh.localToWorld(triA);
                        mesh.localToWorld(triB);
                        mesh.localToWorld(triC);
                        // compute closest point on triangle to query point
                        const triObj = new THREE.Triangle(triA, triB, triC);
                        triObj.closestPointToPoint(point, closest);
                        const dist = closest.distanceTo(point);
                        if (dist <= radius) {
                            const penetration = radius - dist;
                            const normal = point.clone().sub(closest);
                            if (normal.lengthSq() === 0) normal.set((Math.random() - 0.5), 0.1, (Math.random() - 0.5));
                            normal.normalize();
                            collisions.push({ mesh, triangleIndex, closest: closest.clone(), distance: dist, penetration, normal });
                        }
                    }
                });
            } catch (e) {
                // ignore shapecast errors for this mesh
            }
        }
        return collisions;
    }

            // Toggle BVH helper visualization for the flock
            toggleFlockBVHHelper(visible) {
                if (!this.flock) return;
                this.flock.setBVHHelperVisible(visible, this.app.scene);
            }

            // Build BVH and helpers for all meshes in the scene (optionally force rebuild)
            buildAllBVHHelpers(forceRebuild = false) {
                if (!this.app || !this.app.scene) return;
                const scene = this.app.scene;
                // traverse scene and build BVH for meshes
                scene.traverse((obj) => {
                    if (!obj.isMesh) return;
                    const geom = obj.geometry;
                    if (!geom) return;
                    try {
                        if (forceRebuild || !geom.boundsTree) {
                            const opts = this._getBVHOptionsForMesh(obj) || this.bvhOptions;
                            geom.boundsTree = new MeshBVH(geom, opts);
                        }
                    } catch (e) {
                        // ignore BVH build failures per mesh
                        return;
                    }
                    // create helper if not present; store both mesh and helper for collision queries
                    if (!this._bvhHelpers.has(obj.uuid)) {
                        try {
                            // Use a lower depth (e.g. 7) for the helper to show fewer, larger boxes
                            const helper = new MeshBVHHelper(obj, 7);
                            helper.visible = this.showBVHHelper;
                            this._bvhHelpers.set(obj.uuid, { mesh: obj, helper: helper });
                            scene.add(helper);
                        } catch (e) {
                            // ignore helper creation failures
                        }
                    }
                });
                // also create flock helper if present
                if (this.flock) this.flock.createBVHHelper();
            }

            // Toggle showing BVH helpers for all meshes (builds helpers when enabling)
            toggleAllBVHHelpers(visible) {
                this.showBVHHelper = visible;
                    if (visible) {
                        // build BVH and helpers for all meshes (force rebuild to ensure up-to-date)
                        this.buildAllBVHHelpers(true);
                        // ensure each helper is attached to the scene and visible
                        try {
                            for (const entry of this._bvhHelpers.values()) {
                                if (!entry) continue;
                                try {
                                    if (entry.helper) {
                                        entry.helper.visible = true;
                                        if (!entry.helper.parent && this.app && this.app.scene) this.app.scene.add(entry.helper);
                                    }
                                } catch (e) {}
                            }
                        } catch (e) {}
                        // ensure flock helper visible
                        if (this.flock) this.flock.setBVHHelperVisible(true, this.app.scene);
                    } else {
                        // hide and remove all helpers so they don't consume draw costs
                        for (const entry of this._bvhHelpers.values()) {
                            try {
                                if (entry && entry.helper) {
                                    try { entry.helper.visible = false; } catch (e) {}
                                    if (entry.helper.parent) entry.helper.parent.remove(entry.helper);
                                }
                            } catch (e) {}
                        }
                        if (this.flock) this.flock.setBVHHelperVisible(false, this.app.scene);
                    }
            }

            // Remove and dispose all BVH helpers
            clearAllBVHHelpers() {
                for (const [uuid, entry] of this._bvhHelpers.entries()) {
                    try {
                        if (entry && entry.helper && entry.helper.parent) entry.helper.parent.remove(entry.helper);
                    } catch (e) {}
                }
                this._bvhHelpers.clear();
                if (this.flock) this.flock.setBVHHelperVisible(false, this.app.scene);
            }

            /**
             * Debug helper: compute and log triangle counts for scene geometries.
             * Call from console: contents.logGeometryStats();
             */
            logGeometryStats(topN = 25) {
                if (!this.app || !this.app.scene) {
                    console.warn('No app/scene available for geometry stats');
                    return;
                }
                const entries = [];
                let totalTriangles = 0;
                let totalGeometries = 0;

                const addEntry = (obj, triCount, instances) => {
                    const total = triCount * (instances || 1);
                    entries.push({ obj, name: obj.name || obj.type || 'Object', triCount, instances: instances || 1, total });
                    totalTriangles += total;
                    totalGeometries += 1;
                };

                this.app.scene.traverse((obj) => {
                    if (!obj) return;
                    // Mesh or InstancedMesh
                    if (obj.isMesh || obj.isInstancedMesh) {
                        const geom = obj.geometry;
                        if (!geom) return;
                        let tri = 0;
                        try {
                            if (geom.index && geom.index.count) tri = geom.index.count / 3;
                            else if (geom.getAttribute) {
                                const pos = geom.getAttribute('position');
                                if (pos && pos.count) tri = pos.count / 3;
                            }
                        } catch (e) {
                            tri = 0;
                        }
                        let instances = 1;
                        if (obj.isInstancedMesh) {
                            // three.js versions differ: instanceCount or count
                            instances = obj.count || obj.instanceCount || obj.instanceMatrix && obj.instanceMatrix.count || 1;
                        }
                        addEntry(obj, tri, instances);
                    }
                });

                entries.sort((a, b) => b.total - a.total);
                console.info('[GeometryStats] total geometries:', totalGeometries, 'totalTriangles:', totalTriangles);
                const top = entries.slice(0, topN);
                for (let i = 0; i < top.length; i++) {
                    const e = top[i];
                    const path = (() => { try { let p = e.obj.name || e.obj.type || ''; let par = e.obj.parent; while (par) { p = (par.name || par.type || '') + '/' + p; par = par.parent; } return p; } catch (ex) { return e.obj.name || e.obj.type || ''; } })();
                    console.info(`#${i + 1}`, 'tri/instance:', e.triCount, '/', e.instances, 'total:', e.total, 'obj:', path, 'uuid:', e.obj.uuid);
                }
                return { totalGeometries, totalTriangles, entries };
            }

        /**
         * Debug helper: compute and log textures used in the scene and where they are referenced.
         * Call from console: contents.logTextureStats();
         */
        logTextureStats() {
            if (!this.app || !this.app.scene || !this.app.renderer) {
                console.warn('No app/scene available for texture stats');
                return;
            }
            const textures = new Map();
            const addTex = (t, owner) => {
                if (!t) return;
                const id = t.uuid || (t.image && t.image.src) || (t.source && t.source.src) || ('tex_' + (Math.random()*1e9|0));
                if (!textures.has(id)) textures.set(id, { tex: t, refs: 0, owners: new Set() });
                const e = textures.get(id);
                e.refs++;
                if (owner) e.owners.add(owner);
            };

            this.app.scene.traverse((o) => {
                if (!o || !o.material) return;
                const mats = Array.isArray(o.material) ? o.material : [o.material];
                for (const m of mats) {
                    if (!m) continue;
                    ['map','normalMap','displacementMap','bumpMap','roughnessMap','metalnessMap','emissiveMap','aoMap','alphaMap','envMap'].forEach(k => {
                        try { addTex(m[k], o.name || o.type); } catch (e) {}
                    });
                }
            });

            const list = Array.from(textures.values()).map(it => ({ uuid: it.tex.uuid, size: (it.tex.image && (it.tex.image.width || it.tex.image.videoWidth)) || 0, refs: it.refs, owners: Array.from(it.owners).slice(0,5) }));
            list.sort((a,b) => b.refs - a.refs);
            console.info('[TextureStats] totalTextures:', list.length, 'renderer.info.memory.textures:', this.app.renderer.info.memory.textures);
            console.table(list.slice(0, 50));
            return { list, renderer: this.app.renderer.info };
        }

        /**
         * Start watching texture creations (CanvasTexture, VideoTexture, TextureLoader.load).
         * Call from console: app.contents.startTextureWatch();
         * After reproducing the issue, call app.contents.stopTextureWatch(); then
         * app.contents.dumpTextureCreationLog();
         */
        startTextureWatch() {
            if (this._textureWatchActive) return;
            this._textureCreationLog = [];
            this._textureWatchActive = true;
            this._orig = this._orig || {};
            this._textureWatchPatched = this._textureWatchPatched || {};

            // Helper to record
            const record = (type, tex, extra) => {
                try {
                    const entry = {
                        time: Date.now(),
                        type: type,
                        uuid: tex && tex.uuid,
                        size: tex && tex.image && ((tex.image.width || tex.image.videoWidth) || 0),
                        refs: (this.app && this.app.renderer && this.app.renderer.info && this.app.renderer.info.memory) ? this.app.renderer.info.memory.textures : null,
                        stack: (new Error()).stack,
                        extra: extra || null
                    };
                    this._textureCreationLog.push(entry);
                    console.info('[TextureWatch] created', type, 'uuid=', entry.uuid, 'size=', entry.size, 'textures=', entry.refs);
                } catch (e) { /* ignore logging errors */ }
            };

            // Safe patch helper that only overrides when writable/configurable
            const safeOverride = (root, prop, wrapperFactory) => {
                try {
                    const desc = Object.getOwnPropertyDescriptor(root, prop) || { writable: true, configurable: true };
                    if (!this._orig[prop]) this._orig[prop] = root[prop];
                    if (desc.writable) {
                        root[prop] = wrapperFactory(this._orig[prop]);
                        this._textureWatchPatched[prop] = 'assigned';
                        return true;
                    } else if (desc.configurable) {
                        Object.defineProperty(root, prop, { value: wrapperFactory(this._orig[prop]), writable: true, configurable: true });
                        this._textureWatchPatched[prop] = 'defined';
                        return true;
                    } else {
                        console.warn('[TextureWatch] property', prop, 'is not writable/configurable - skipping patch');
                        this._textureWatchPatched[prop] = 'skipped';
                        return false;
                    }
                } catch (e) {
                    console.warn('[TextureWatch] failed to patch', prop, e);
                    this._textureWatchPatched[prop] = 'error';
                    return false;
                }
            };

            // Patch CanvasTexture if possible
            safeOverride(THREE, 'CanvasTexture', (OrigCanvas) => {
                if (!OrigCanvas) return OrigCanvas;
                return function(...args) {
                    const tex = new OrigCanvas(...args);
                    record('CanvasTexture', tex);
                    return tex;
                };
            });

            // Patch VideoTexture if possible
            safeOverride(THREE, 'VideoTexture', (OrigVideo) => {
                if (!OrigVideo) return OrigVideo;
                return function(...args) {
                    const tex = new OrigVideo(...args);
                    record('VideoTexture', tex);
                    return tex;
                };
            });

            // Patch TextureLoader.load (prototype should be writable)
            try {
                if (!this._orig.TextureLoader_load) this._orig.TextureLoader_load = THREE.TextureLoader.prototype.load;
                const OrigLoad = this._orig.TextureLoader_load;
                const self = this;
                THREE.TextureLoader.prototype.load = function(url, onLoad, onProgress, onError) {
                    const tex = OrigLoad.call(this, url, (t) => {
                        try { record('TextureLoader.onLoad', t, { url }); } catch (e) {}
                        if (onLoad) onLoad(t);
                    }, onProgress, onError);
                    try { record('TextureLoader.call', tex, { url }); } catch (e) {}
                    return tex;
                };
                this._textureWatchPatched['TextureLoader_load'] = true;
            } catch (e) { console.warn('[TextureWatch] failed to patch TextureLoader.load', e); }
        }

        stopTextureWatch() {
            if (!this._textureWatchActive) return;
            this._textureWatchActive = false;
            try {
                // Restore only what we patched and only if possible
                try {
                    if (this._textureWatchPatched && (this._textureWatchPatched.CanvasTexture === 'assigned' || this._textureWatchPatched.CanvasTexture === 'defined')) {
                        const desc = Object.getOwnPropertyDescriptor(THREE, 'CanvasTexture') || {};
                        if (desc.writable) {
                            THREE.CanvasTexture = this._orig.CanvasTexture;
                        } else if (desc.configurable) {
                            Object.defineProperty(THREE, 'CanvasTexture', { value: this._orig.CanvasTexture, writable: true, configurable: true });
                        } else {
                            console.warn('[TextureWatch] cannot restore CanvasTexture: property not writable/configurable');
                        }
                    }
                } catch (e) { console.warn('[TextureWatch] restore CanvasTexture failed', e); }

                try {
                    if (this._textureWatchPatched && (this._textureWatchPatched.VideoTexture === 'assigned' || this._textureWatchPatched.VideoTexture === 'defined')) {
                        const desc2 = Object.getOwnPropertyDescriptor(THREE, 'VideoTexture') || {};
                        if (desc2.writable) {
                            THREE.VideoTexture = this._orig.VideoTexture;
                        } else if (desc2.configurable) {
                            Object.defineProperty(THREE, 'VideoTexture', { value: this._orig.VideoTexture, writable: true, configurable: true });
                        } else {
                            console.warn('[TextureWatch] cannot restore VideoTexture: property not writable/configurable');
                        }
                    }
                } catch (e) { console.warn('[TextureWatch] restore VideoTexture failed', e); }

                try {
                    if (this._textureWatchPatched && this._textureWatchPatched.TextureLoader_load && this._orig && this._orig.TextureLoader_load) {
                        THREE.TextureLoader.prototype.load = this._orig.TextureLoader_load;
                    }
                } catch (e) { console.warn('[TextureWatch] restore TextureLoader.load failed', e); }

            } catch (e) { console.warn('Failed to fully restore original texture constructors:', e); }
            console.info('[TextureWatch] stopped. Recorded entries:', (this._textureCreationLog && this._textureCreationLog.length) || 0);
        }

        dumpTextureCreationLog() {
            if (!this._textureCreationLog) {
                console.warn('No texture creation log found. Call startTextureWatch() first.');
                return;
            }
            console.table(this._textureCreationLog.map((e) => ({ time: new Date(e.time).toISOString(), type: e.type, uuid: e.uuid, size: e.size, texturesNow: e.refs }))); 
            return this._textureCreationLog;
        }

        /**
         * Polling watcher: periodically sample renderer.info.memory.textures and record increases.
         * Useful when constructors are read-only and monkey-patching isn't possible.
         * Call from console: app.contents.startTexturePoll(200, true);
         * Params: intervalMs = milliseconds between samples (default 250), dumpOnIncrease = call logTextureStats() when increase detected
         */
        startTexturePoll(intervalMs = 250, dumpOnIncrease = false) {
            if (!this.app || !this.app.renderer) {
                console.warn('No app/renderer available to poll');
                return;
            }
            if (this._texturePollActive) return;
            this._texturePollActive = true;
            this._texturePollLog = [];
            this._texturePollLast = (this.app.renderer.info && this.app.renderer.info.memory) ? this.app.renderer.info.memory.textures : 0;
            this._texturePollHandle = setInterval(() => {
                try {
                    const cur = (this.app.renderer.info && this.app.renderer.info.memory) ? this.app.renderer.info.memory.textures : 0;
                    if (cur > this._texturePollLast) {
                        const entry = { time: Date.now(), previous: this._texturePollLast, current: cur };
                        if (dumpOnIncrease) {
                            try {
                                const stats = this.logTextureStats();
                                entry.snapshot = stats && stats.list ? stats.list.slice(0, 50) : null;
                            } catch (e) { entry.snapshot = null; }
                        }
                        entry.stack = (new Error()).stack;
                        this._texturePollLog.push(entry);
                        console.warn('[TexturePoll] textures increased', entry.previous, '->', entry.current);
                    }
                    this._texturePollLast = cur;
                } catch (e) {
                    // ignore
                }
            }, intervalMs);
            console.info('[TexturePoll] started; intervalMs=', intervalMs, 'dumpOnIncrease=', !!dumpOnIncrease);
        }

        stopTexturePoll() {
            if (!this._texturePollActive) return;
            clearInterval(this._texturePollHandle);
            this._texturePollActive = false;
            console.info('[TexturePoll] stopped. Recorded entries:', (this._texturePollLog && this._texturePollLog.length) || 0);
        }

        dumpTexturePollLog() {
            if (!this._texturePollLog) {
                console.warn('No texture poll log found. Call startTexturePoll() first.');
                return;
            }
            console.table(this._texturePollLog.map(e => ({ time: new Date(e.time).toISOString(), prev: e.previous, cur: e.current })));
            return this._texturePollLog;
        }
    // spawnRandomBubble() {
    //     // bubbles disabled
    // }

    spawnRandomRock() {
        // choose random x,z inside floor area
        // plane is 20x20 centered at origin -> radius is 10
        const area = 9.5;
        const x = (Math.random() * 2 - 1) * area;
        const z = (Math.random() * 2 - 1) * area;
        const y = 0.05; // sit on plane
        
        // tiny rocks, varying sizes
        const size = 0.2 + Math.random() * 0.5;
        const rock = new MyRock({ size: size, detail: 1 });
        rock.position.set(x, y, z);
        // random rotation
        rock.rotation.x = Math.random() * Math.PI;
        rock.rotation.y = Math.random() * Math.PI;
        rock.rotation.z = Math.random() * Math.PI;
        
        // Enable shadows and build BVH for rock meshes
        rock.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                // Build BVH immediately so it's collidable
                if (child.geometry && !child.geometry.boundsTree) {
                    try {
                        const opts = this._getBVHOptionsForMesh(child) || this.bvhOptions;
                        child.geometry.boundsTree = new MeshBVH(child.geometry, opts);
                    } catch (e) { /* ignore */ }
                }
            }
        });
        
        this.rockPool.push(rock);
        this.rocksGroup.add(rock);

        this.buildObstacleList();
    }

    updateRockCount(newCount) {
        const currentCount = this.rockPool.length;
        
        if (newCount > currentCount) {
            // Spawn more rocks
            for (let i = 0; i < newCount - currentCount; ++i) {
                this.spawnRandomRock();
            }
        } else if (newCount < currentCount) {
            // Remove rocks
            const toRemove = currentCount - newCount;
            for (let i = 0; i < toRemove; ++i) {
                if (this.rockPool.length > 0) {
                    const rock = this.rockPool.pop();
                    if (rock.parent) rock.parent.remove(rock);
                }
            }
        }
        
        this.maxRocks = newCount;
    }

    // Update color adjustment for all rock shaders (used when DOF is toggled)
    updateRockShaderColors(adjustValue) {
        this.rocksGroup.traverse((obj) => {
            if (obj.isMesh && obj.material && obj.material.uniforms && obj.material.uniforms.colorAdjust) {
                obj.material.uniforms.colorAdjust.value = adjustValue;
            }
        });
    }

    spawnRandomCoral() {
        // spawn corals within plane bounds (plane size 20 -> +/-10)
        const cx = (Math.random() * 2 - 1) * 9.5;
        const cz = (Math.random() * 2 - 1) * 9.5;
        const cy = 0; // sit on plane
        const size = 1.7 + Math.random() * 1.0;
        const complexity = 5 + Math.floor(Math.random() * 6); // 5..10
        const color = new THREE.Color().setHSL(0.02 + Math.random() * 0.25, 0.6, 0.5);
        const coral = new MyCoral({ size: size, complexity: complexity, color: color.getHex(), texture: this.coralTexture });
        // allow coral instances to access app.camera for proper LOD updates
        coral.app = this.app;
        coral.position.set(cx, cy, cz);
        // Enable shadows on all coral meshes (including LOD levels)
        coral.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                // Build BVH immediately so it's collidable
                if (child.geometry && !child.geometry.boundsTree) {
                    try {
                        const opts = this._getBVHOptionsForMesh(child) || this.bvhOptions;
                        child.geometry.boundsTree = new MeshBVH(child.geometry, opts);
                    } catch (e) { /* ignore */ }
                }
            }
        });
        this.coralsGroup.add(coral);
        this.coralPool.push(coral);
        // update obstacle list so new coral is considered for collisions
        this.buildObstacleList();
    }

    spawnRandomStarfish() {
        // choose random x,z inside floor area (approx -35..35) and y slightly above plane
        // limit starfish to plane bounds (plane size 20 -> +/-10)
        const area = 9.5;
        const x = (Math.random() * 2 - 1) * area;
        const z = (Math.random() * 2 - 1) * area;
        const y = 0.02 + Math.random() * 0.06;
        const basePos = new THREE.Vector3(x, y, z);
        if (this.starfishPool.length < this.maxStarfish) {
            // make starfish smaller (tinnier) and thinner, and do NOT use the fish scales texture
            const radius = 0.12 + Math.random() * 0.18; // 0.12 .. 0.3
            const thickness = 0.01 + Math.random() * 0.03; // very thin
            const detail = 12; // more tessellation for texturing
            const sf = new MyStarfish({ radius: radius, detail: detail, thickness: thickness, texture: this.coralTexture });
            sf.position.copy(basePos);
            sf.rotation.x = -Math.PI / 2; // lay flat on plane
            
            // Enable shadows on starfish meshes
            sf.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });
            
            this.starfishPool.push(sf);
            this.starfishGroup.add(sf);
        } else {
            // reuse pool
            const i = Math.floor(Math.random() * this.starfishPool.length);
            const s = this.starfishPool[i];
            s.position.copy(basePos);
            if (!s.parent) this.starfishGroup.add(s);
        }
    }
    
    /**
     * updates the diffuse plane color and the material
     * @param {THREE.Color} value 
     */
    updateDiffusePlaneColor(value) {
        this.diffusePlaneColor = value
        this.planeMaterial.color.set(this.diffusePlaneColor)
    }
    /**
     * updates the specular plane color and the material
     * @param {THREE.Color} value 
     */
    updateSpecularPlaneColor(value) {
        this.specularPlaneColor = value
        this.planeMaterial.specular.set(this.specularPlaneColor)
    }
    /**
     * updates the plane shininess and the material
     * @param {number} value 
     */
    updatePlaneShininess(value) {
        this.planeShininess = value
        this.planeMaterial.shininess = this.planeShininess
    }
    
    
    updateWireframe(enabled) {
        this.app.scene.traverse((object) => {
        if (object.isMesh) {
            if (Array.isArray(object.material)) {
            object.material.forEach((mat) => {
                mat.wireframe = enabled;
            });
            } else {
                object.material.wireframe = enabled;
            }
        }
        });
    }

    _handleKeyDown(event) {
        this.keysPressed[event.key] = true;
    }

    _handleKeyUp(event) {
        this.keysPressed[event.key] = false;
    }

    /**
     * updates the contents
     * this method is called from the render method of the app
     * 
     */
    update() {
        const now = () => (typeof performance !== 'undefined') ? performance.now() : Date.now();
        const frameStart = now();
    let flockTime = 0;
        let coralTime = 0;
        let ventTime = 0;
        let marineSnowTime = 0;
        let submarineTime = 0;
        let submarineCollisionTime = 0;
        let instancedCoralTime = 0;

        const delta = (this.app && this.app.timePaused) ? 0 : this._clock.getDelta();
        const elapsed = (this.app && this.app.timePaused) ? this._clock.elapsedTime : this._clock.elapsedTime;

    // caustics update disabled

        const flockStart = now();
        if (this.flock) this.flock.update(delta);
        flockTime = now() - flockStart;

        const coralStart = now();
        for (let i = 0; i < this.coralPool.length; ++i) {
            const c = this.coralPool[i];
            if (c) c.update(delta);
        }
        coralTime = now() - coralStart;

        const ventStart = now();
        if (this.hydroVent) {
            this.hydroVent.update(elapsed);
            if (this.bubbleLODEnabled && this.app && this.app.camera) {
                const ventWorldPos = new THREE.Vector3();
                this.hydroVent.getWorldPosition(ventWorldPos);
                const camPos = this.app.camera.position;
                const dist = ventWorldPos.distanceTo(camPos);
                if (dist > this.bubbleLODDistance) {
                    this.hydroVent.setLOD('low');
                    this.bubbleLODStatus = 'ON (Low Detail)';
                } else {
                    this.hydroVent.setLOD('high');
                    this.bubbleLODStatus = 'OFF (High Detail)';
                }
            } else {
                this.hydroVent.setLOD('high');
                this.bubbleLODStatus = 'OFF (High Detail)';
            }
        }
        if (this.tv && typeof this.tv.update === 'function') this.tv.update(delta);
        ventTime = now() - ventStart;

        const marineSnowStart = now();
        if (this.marineSnow) this.marineSnow.update(delta);
        for (let i = this.sandPuffs.length - 1; i >= 0; i--) {
            const puff = this.sandPuffs[i];
            if (puff) puff.update(delta);
            if (!puff || puff.isFinished) {
                if (puff) puff.dispose();
                this.sandPuffs.splice(i, 1);
            }
        }
        marineSnowTime = now() - marineSnowStart;

        const submarineStart = now();
        if (this.submarine) {
            this.submarine.handleKeyboard(this.keysPressed);
            this.submarine.update(delta);
        }
        submarineTime = now() - submarineStart;

        const submarineCollisionStart = now();
        if (this.submarine && this.enableCollisions) {
            try {
                const sub = this.submarine;
                const collisionMesh = sub.body || sub;
                if (!collisionMesh.geometry.boundsTree) {
                    const opts = this._getBVHOptionsForMesh(collisionMesh) || this.bvhOptions;
                    collisionMesh.geometry.boundsTree = new MeshBVH(collisionMesh.geometry, opts);
                }
                sub.updateMatrixWorld();
                const subMatrix = collisionMesh.matrixWorld;
                const subInverseMatrix = subMatrix.clone().invert();
                const candidateMeshes = [];
                const subWorldPos = new THREE.Vector3();
                collisionMesh.getWorldPosition(subWorldPos);
                const broadphaseRadius = 2.5;
                const addMeshesFromGroup = (group) => {
                    if (!group) return;
                    group.traverse((m) => {
                        if (m && m.isMesh && m.geometry && m.geometry.boundsTree) {
                            if (m === this.planeMesh) return;
                            const meshPos = new THREE.Vector3();
                            m.getWorldPosition(meshPos);
                            let meshRadius = 1.0;
                            if (m.geometry.boundingSphere) {
                                const s = new THREE.Vector3();
                                m.getWorldScale(s);
                                meshRadius = m.geometry.boundingSphere.radius * Math.max(s.x, s.y, s.z);
                            }
                            const dist = subWorldPos.distanceTo(meshPos);
                            if (dist < (broadphaseRadius + meshRadius)) candidateMeshes.push(m);
                        }
                    });
                };
                addMeshesFromGroup(this.coralsGroup);
                addMeshesFromGroup(this.rocksGroup);
                addMeshesFromGroup(this.terrainGroup);
                // Only add the TV's merged body (and screen) to collision candidates.
                // MyTv merges many small parts into `bodyMesh` and keeps `screen` separate.
                if (this.tv) {
                    if (this.tv.bodyMesh && this.tv.bodyMesh.geometry && this.tv.bodyMesh.geometry.boundsTree) candidateMeshes.push(this.tv.bodyMesh);
                    if (this.tv.screen && this.tv.screen.geometry && this.tv.screen.geometry.boundsTree) candidateMeshes.push(this.tv.screen);
                }
                if (this.tv2) {
                    if (this.tv2.bodyMesh && this.tv2.bodyMesh.geometry && this.tv2.bodyMesh.geometry.boundsTree) candidateMeshes.push(this.tv2.bodyMesh);
                    if (this.tv2.screen && this.tv2.screen.geometry && this.tv2.screen.geometry.boundsTree) candidateMeshes.push(this.tv2.screen);
                }
                if (this.planeMesh && this.planeMesh.geometry && this.planeMesh.geometry.boundsTree) {
                    if (!candidateMeshes.includes(this.planeMesh)) {
                        if (subWorldPos.y < 10.0) candidateMeshes.push(this.planeMesh);
                    }
                }
                // Perform Mesh-to-Mesh collision check
                const collisionGeom = sub.collisionGeometry || collisionMesh.geometry;
                const posAttr = collisionGeom.getAttribute('position');
                
                // Pre-calculate world vertices for the submarine once (reuse array)
                if (this._subWorldVertices.length !== posAttr.count) {
                    this._subWorldVertices = Array.from({ length: posAttr.count }, () => new THREE.Vector3());
                }
                
                for (let i = 0; i < posAttr.count; i++) {
                    this._subWorldVertices[i].fromBufferAttribute(posAttr, i);
                    this._subWorldVertices[i].applyMatrix4(subMatrix);
                }

                let totalPush = new THREE.Vector3();
                let count = 0;
                const localVertex = this._tmpVec;
                const inverseOtherMatrix = this._tmpMat;

                for (const otherMesh of candidateMeshes) {
                    inverseOtherMatrix.copy(otherMesh.matrixWorld).invert();
                    
                    for (const worldV of this._subWorldVertices) {
                        localVertex.copy(worldV).applyMatrix4(inverseOtherMatrix);
                        
                        const hit = otherMesh.geometry.boundsTree.closestPointToPoint(localVertex, otherMesh.geometry, 0.2);
                        if (hit && hit.distance < 0.2) {
                            const hitPointWorld = this._tmpVec2.copy(hit.point).applyMatrix4(otherMesh.matrixWorld);
                            const normalWorld = this._tmpVec3.copy(worldV).sub(hitPointWorld).normalize();
                            const penetration = 0.2 - hit.distance;
                            totalPush.add(normalWorld.multiplyScalar(penetration));
                            count++;
                        }
                    }
                }
                if (count > 0) {
                    totalPush.divideScalar(count);
                    sub.position.add(totalPush);
                    if (typeof sub.forwardSpeed === 'number') sub.forwardSpeed = 0;
                    if (typeof sub.verticalSpeed === 'number') sub.verticalSpeed = 0;
                }
            } catch (e) { console.warn("Collision error:", e); }
        }
        submarineCollisionTime = now() - submarineCollisionStart;

        const instancedCoralStart = now();
        try { this._syncCoralInstancedTransforms(); } catch (e) {}
        instancedCoralTime = now() - instancedCoralStart;

        if (this.app.activeCameraName === 'Submarine' && this.submarine) {
            const rotY = this.submarine.rotation.y + this.submarine.periscopeGroup.rotation.y;
            const cosY = Math.cos(rotY);
            const sinY = Math.sin(rotY);
            const targetPos = this.submarine.position.clone().add(new THREE.Vector3(10*cosY, 0, -10*sinY));
            const SubPos = this.submarine.periscopeGroup.position.clone().add(this.submarine.position).add(new THREE.Vector3(cosY * 0.35, 0.7, -sinY * 0.35));
            this.app.camera.position.copy(SubPos);
            this.app.camera.lookAt(targetPos);
        }

        const totalTime = now() - frameStart;
        const perf = this._perfSamples;
        perf.frame++;
        perf.flock += flockTime;
        perf.coral += coralTime;
        perf.vent += ventTime;
        perf.marineSnow += marineSnowTime;
        perf.submarine += submarineTime;
        perf.submarineCollision += submarineCollisionTime;
        perf.instancedCoral += instancedCoralTime;
        perf.total += totalTime;
        if (perf.frame % 120 === 0) {
            const denom = perf.frame;
            console.info('[Perf][Contents]',
        // caustics timing removed
                'flock:', (perf.flock / denom).toFixed(3), 'ms',
                'coral:', (perf.coral / denom).toFixed(3), 'ms',
                'vent:', (perf.vent / denom).toFixed(3), 'ms',
                'snow:', (perf.marineSnow / denom).toFixed(3), 'ms',
                'sub:', (perf.submarine / denom).toFixed(3), 'ms',
                'subColl:', (perf.submarineCollision / denom).toFixed(3), 'ms',
                'instCoral:', (perf.instancedCoral / denom).toFixed(3), 'ms',
                'total:', (perf.total / denom).toFixed(3), 'ms');
            perf.frame = 0;
            perf.flock = 0;
            perf.coral = 0;
            perf.vent = 0;
            perf.marineSnow = 0;
            perf.submarine = 0;
            perf.submarineCollision = 0;
            perf.instancedCoral = 0;
            perf.total = 0;
        }
    }

    // Pointer down handler for picking/selecting objects
    _onPointerDown(event) {
        const rect = this.app.renderer.domElement.getBoundingClientRect();
        this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(this.pointer, this.app.camera);
        // Only allow clicks on the submarine and the plane mesh. Keep plane spawn behavior.
        const pickTargets = [];
        if (this.planeMesh) pickTargets.push(this.planeMesh);
        if (this.submarine) pickTargets.push(this.submarine);
        const intersects = this.raycaster.intersectObjects(pickTargets, true);
        if (intersects && intersects.length > 0) {
            const firstHit = intersects[0];
            if (firstHit && firstHit.object === this.planeMesh) {
                this._spawnSandPuff(firstHit.point);
                return;
            }

            // Helper: determine if an object is a descendant of `root`
            const isDescendantOf = (root, obj) => {
                while (obj) {
                    if (obj === root) return true;
                    obj = obj.parent;
                }
                return false;
            };

            // Debug: log intersected objects for pointer picking
            try {
                const hits = intersects.map((h) => ({
                    name: h.object && (h.object.name || h.object.type || (h.object.constructor && h.object.constructor.name)),
                    uuid: h.object && h.object.uuid,
                    distance: h.distance
                }));
                console.log('Pointer intersects:', hits);
            } catch (e) { /* ignore logging errors */ }

            // If any intersect belongs to the submarine (descendant), toggle shield
            let toggled = false;
            for (let i = 0; i < intersects.length; i++) {
                const obj = intersects[i].object;
                if (this.submarine && isDescendantOf(this.submarine, obj)) {
                    try {
                        if (typeof this.submarine.showShield === 'function') {
                            const prev = !!this.submarine._shieldEnabled;
                            this.submarine.showShield(!prev);
                            console.log(`Submarine shield toggled from ${prev} -> ${!prev}`);
                            toggled = true;
                        }
                    } catch (e) { /* ignore */ }
                    break;
                }
            }

            if (toggled) {
                return;
            }
        }
    }

    _spawnSandPuff(point) {
        if (!this.app || !this.app.scene) return;
        const spawnPoint = point ? point.clone() : new THREE.Vector3();
        const puff = new MySandPuff({
            scene: this.app.scene,
            position: spawnPoint,
            floorY: this.sandPuffFloorY || 0
        });
        this.sandPuffs.push(puff);
        if (this.sandPuffs.length > this.maxSandPuffs) {
            const oldest = this.sandPuffs.shift();
            if (oldest) oldest.dispose();
        }
    }

    _findFreeTVPosition(range = 10, minDist = 1.6, maxAttempts = 40, extra = []) {
        const candidates = [];
        const pushPos = (obj) => {
            if (!obj || !obj.getWorldPosition) return;
            obj.getWorldPosition(this._tmpVec);
            candidates.push(this._tmpVec.clone());
        };
        const pushGroupChildren = (group) => {
            if (!group) return;
            for (const c of group.children) {
                if (c && c.getWorldPosition) {
                    c.getWorldPosition(this._tmpVec);
                    candidates.push(this._tmpVec.clone());
                }
            }
        };

        pushGroupChildren(this.rocksGroup);
        pushGroupChildren(this.coralsGroup);
        pushGroupChildren(this.starfishGroup);
        pushGroupChildren(this.ventsGroup);
        if (this.submarine) pushPos(this.submarine);
        if (Array.isArray(extra)) {
            for (const p of extra) {
                if (p && p.isVector3) candidates.push(p.clone());
            }
        }

        for (let i = 0; i < maxAttempts; i++) {
            const x = (Math.random() * 2 - 1) * range;
            const z = (Math.random() * 2 - 1) * range;
            const candidate = new THREE.Vector3(x, 0, z);
            let ok = true;
            for (const pos of candidates) {
                if (pos.distanceTo(candidate) < minDist) { ok = false; break; }
            }
            if (ok) return candidate;
        }
        return new THREE.Vector3((Math.random() * 2 - 1) * range * 0.5, 0, (Math.random() * 2 - 1) * range * 0.5);
    }

    // Procedurally generate a sand color/albedo texture with height-based gradient blending
    _generateSandTexture(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // base sandy color
        ctx.fillStyle = '#c9a876';
        ctx.fillRect(0, 0, width, height);

        // add multi-scale Perlin-like noise for smooth, natural appearance
        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;
        for (let i = 0; i < width * height; i++) {
            const x = i % width;
            const y = Math.floor(i / width);
            
            // Multi-scale noise for smooth variation with fine detail
            const noise1 = this._perlinLike(x * 0.01, y * 0.01, 0);      // Large scale
            const noise2 = this._perlinLike(x * 0.03, y * 0.03, 1);      // Medium scale
            const noise3 = this._perlinLike(x * 0.08, y * 0.08, 2);      // Fine detail
            
            const smoothNoise = noise1 * 0.6 + noise2 * 0.3 + noise3 * 0.1;
            
            // Height-based gradient: darken in low areas, lighten on ridges
            // Use noise3 (fine detail) as height indicator for local ridges
            const heightGradient = noise3 * 0.5;  // ridges lighter, valleys darker
            const variation = (smoothNoise + heightGradient) * 30;

            const baseColor = 200;
            const color = Math.floor(baseColor + variation);
            const idx = i * 4;
            data[idx] = Math.max(140, Math.min(255, color));
            data[idx + 1] = Math.max(140, Math.min(255, Math.floor(color * 0.97)));
            data[idx + 2] = Math.max(140, Math.min(255, Math.floor(color * 0.92)));
            data[idx + 3] = 255;
        }
        ctx.putImageData(imageData, 0, 0);

        const tex = new THREE.CanvasTexture(canvas);
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipMapLinearFilter;
        tex.generateMipmaps = true;
        return tex;
    }

    // Procedurally generate a sand normal map
    _generateSandNormal(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#8080ff'; // neutral blue normal (0.5, 0.5, 1.0)
        ctx.fillRect(0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;
        for (let i = 0; i < width * height; i++) {
            const x = i % width;
            const y = Math.floor(i / width);
            // use two frequencies for sand ripples
            const n1 = this._perlinLike(x * 0.02, y * 0.02, 0);
            const n2 = this._perlinLike(x * 0.08, y * 0.08, 1);
            const nz = Math.max(0.3, 1 - Math.abs(n1 * 0.5 + n2 * 0.3) * 0.3);
            const nx = Math.sin(n1 * Math.PI * 2) * 0.3;
            const ny = Math.cos(n2 * Math.PI * 2) * 0.3;
            // encode normal: (nx, ny, nz) -> (R, G, B)
            const r = Math.floor((nx + 1) * 127.5);
            const g = Math.floor((ny + 1) * 127.5);
            const b = Math.floor(nz * 255);
            const idx = i * 4;
            data[idx] = r;
            data[idx + 1] = g;
            data[idx + 2] = b;
            data[idx + 3] = 255;
        }
        ctx.putImageData(imageData, 0, 0);

        const tex = new THREE.CanvasTexture(canvas);
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipMapLinearFilter;
        tex.generateMipmaps = true;
        return tex;
    }

    // Simple hash-based Perlin-like noise
    _perlinLike(x, y, seed) {
        const xi = Math.floor(x) + seed * 73;
        const yi = Math.floor(y) + seed * 97;
        const xf = x - Math.floor(x);
        const yf = y - Math.floor(y);

        const n00 = Math.sin(xi * 12.9898 + yi * 78.233 + seed) * 43758.5453;
        const n10 = Math.sin((xi + 1) * 12.9898 + yi * 78.233 + seed) * 43758.5453;
        const n01 = Math.sin(xi * 12.9898 + (yi + 1) * 78.233 + seed) * 43758.5453;
        const n11 = Math.sin((xi + 1) * 12.9898 + (yi + 1) * 78.233 + seed) * 43758.5453;

        const u = xf * xf * (3 - 2 * xf);
        const v = yf * yf * (3 - 2 * yf);

        const nx0 = (n00 % 1) + 0.5;
        const nx1 = (n10 % 1) + 0.5;
        const n0 = nx0 + u * ((n00 % 1) + 0.5 - nx0);
        const n1 = nx1 + u * ((n10 % 1) + 0.5 - nx1);
        return (n0 + v * (n1 - n0)) - 0.5;
    }

    // Generate a subtle displacement map for sand ripples and parallax effect
    _generateSandDisplacement(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // Fill with neutral grey (0.5 = no displacement)
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;

        for (let i = 0; i < width * height; i++) {
            const x = i % width;
            const y = Math.floor(i / width);

            // Multi-frequency ripple patterns for subtle displacement
            // Uses two noise scales to create organic ripple effect
            const n1 = this._perlinLike(x * 0.02, y * 0.02, 10);  // Large ripples
            const n2 = this._perlinLike(x * 0.06, y * 0.06, 11);  // Medium ripples
            
            // Combine for gentle undulating surface
            const displacement = (n1 * 0.7 + n2 * 0.3) * 0.5;
            
            // Center around 0.5 (neutral), range ~0.3 to 0.7 for subtle effect
            const value = Math.floor((0.5 + displacement * 0.4) * 255);

            const idx = i * 4;
            data[idx] = value;      // R
            data[idx + 1] = value;  // G
            data[idx + 2] = value;  // B
            data[idx + 3] = 255;    // A
        }

        ctx.putImageData(imageData, 0, 0);

        const tex = new THREE.CanvasTexture(canvas);
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipMapLinearFilter;
        tex.generateMipmaps = true;
        return tex;
    }
}

export { MyContents };
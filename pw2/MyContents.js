import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast, MeshBVHHelper } from '../lib/three-mesh-bvh/index.module.js';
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
            bubbleUpdate: 0,
            bubbleSpawn: 0,
            bubbleLegacy: 0,
            flock: 0,
            coral: 0,
            submarine: 0,
            submarineCollision: 0,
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
        // Tune `maxLeafTris` smaller to get more, smaller BVH nodes.
        this.bvhOptions = { maxLeafTris: 8 };
        this._lastCollisionLog = 0;

        // Collision sphere visualization
        this.showCollisionSphere = false;
        this._collisionSphereHelper = null;
        this._obstacleHelpers = new Map(); // Map of obstacle mesh uuid -> helper sphere
        this._tmpVec = new THREE.Vector3();

        // multiple bubbles (disabled)
        // this.bubblePool = [];           // array of MyBubble instances
        // this.maxBubbles = 20;          // pool size
        // this.initialBubbles = 10;       // spawn at init
        // this.spawnInterval = 0.25;     // seconds between spawns (if using incremental spawning)
        // this._spawnTimer = 0;

        // multiple fish
        this.fishPool = [];
        this.maxFish = 80;          // pool size
        this.initialFish = 5;       // spawn at init
        this.spawnFishInterval = 0.25;     // seconds between spawns (if using incremental spawning)

        this.coralPool = [];
        this.maxCorals = 20;

        this.starfishPool = [];
        this.maxStarfish = 20; // pool cap (we'll spawn 5 initially)

        this.rockPool = [];
        this.maxRocks = 50;  // current rock count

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
        this.sandTexture.repeat.set(12, 12);
        this.sandNormal.wrapS = THREE.RepeatWrapping;
        this.sandNormal.wrapT = THREE.RepeatWrapping;
        this.sandNormal.repeat.set(12, 12);
        this.sandDisplacement.wrapS = THREE.RepeatWrapping;
        this.sandDisplacement.wrapT = THREE.RepeatWrapping;
        this.sandDisplacement.repeat.set(12, 12);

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
                
                // If TVs are already created, apply texture immediately
                if (this.tv) this.tv.setVideoTexture(this.tvVideoTexture);
                if (this.tv2) this.tv2.setVideoTexture(this.tvVideoTexture);
                
                // Ensure video plays
                this.tvVideoElement.play().catch(e => console.warn("Video autoplay blocked:", e));
            } catch (e) {
                console.error("Error creating video texture:", e);
            }
        });


        // create animated caustics texture
        this._causticCanvas = document.createElement('canvas');
        this._causticCanvas.width = 256;
        this._causticCanvas.height = 256;
        this._causticCtx = this._causticCanvas.getContext('2d');
        this.causticsTexture = new THREE.CanvasTexture(this._causticCanvas);
        this.causticsTexture.wrapS = THREE.RepeatWrapping;
        this.causticsTexture.wrapT = THREE.RepeatWrapping;
        this.causticsTexture.repeat.set(4, 4);
        // throttle caustics updates (ms) to avoid uploading texture every frame
        this._causticUpdateIntervalMs = 120; // ~8 updates/sec
        this._lastCausticUpdate = 0;


        

        // plane related attributes (seafloor)
        this.diffusePlaneColor = "#997755"  // Sandy brown
        this.specularPlaneColor = "#6b5d50"  // Muted sand specular
        this.planeShininess = 20  // low shine for sand

        this.planeMaterial = new THREE.MeshStandardMaterial( {
            color: this.diffusePlaneColor,
            map: this.sandTexture,
            normalMap: this.sandNormal,
            normalScale: new THREE.Vector2(0.5, 0.5),
            displacementMap: this.sandDisplacement,
            displacementScale: 0.02,
            displacementBias: -0.5 * 0.02, // center displacement so scaling doesn't shift the floor up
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
        let plane = new THREE.PlaneGeometry( 20, 20, 80, 80 );
        this.planeMesh = new THREE.Mesh( plane, this.planeMaterial );
        this.planeMesh.rotation.x = -Math.PI / 2;
        this.planeMesh.position.y = -0;
        this.planeMesh.receiveShadow = true;
        this.sandPuffFloorY = this.planeMesh.position.y;

        // expose ground reference for GUI controls
        this.ground = this.planeMesh;

        // add plane to terrain group so it's organized
        this.terrainGroup.add(this.planeMesh);
        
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

        // spawn 5 starfish randomly using tessellated textured geometry
        for (let i = 0; i < 5; ++i) this.spawnRandomStarfish();

        // Apply a Perlin-noise shader to the first coral to add subtle organic variation
        try {
            if (this.coralsGroup.children.length > 0) {
                const first = this.coralsGroup.children[0];
                if (first && typeof first.applyNoiseShader === 'function') first.applyNoiseShader();
            }
        } catch (e) {}

        // bubbles disabled: skip initial bubble spawn
        // for (let i = 0; i < this.initialBubbles; ++i) {
        //     this.spawnRandomBubble();
        // }

        // Create a flock using MyFlock which will manage fish movement and animation.
    this.flock = new MyFlock({ app: this.app, count: this.maxFish, center: new THREE.Vector3(0, 1.2, 0), spawnRadius: 3.0, scalesTexture: this.scalesTexture });
        this.fishGroup.add(this.flock.group);

        // Add a hydrothermal vent (GPU particles)
        const ventPos = new THREE.Vector3((Math.random() * 2 - 1) * 6.0, 0.0, (Math.random() * 2 - 1) * 6.0);
        this.hydroVent = new MyVent({ count: 25000, radius: 0.35, height: 5.0, position: ventPos });
        // build an agglomerate of rocks as the vent base
        const clusterCount = THREE.MathUtils.randInt(5, 8);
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
            // Ensure vent rocks keep the default procedural material (do not use the shader variant)
            if (rock && typeof rock.disableShader === 'function') {
                try { rock.disableShader(); } catch (e) { /* ignore */ }
            }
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
        const tvPos1 = this._findFreeTVPosition(7, 1.8, 50, tvPlaced);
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
        const tvPos2 = this._findFreeTVPosition(7, 1.8, 50, tvPlaced);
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
                        try { obj.geometry.boundsTree = new MeshBVH(obj.geometry, this.bvhOptions); } catch (e) { /* ignore */ }
                    }
                });
            }
            this.coralsGroup.traverse(obj => {
                if (obj.isMesh && obj.geometry && !obj.geometry.boundsTree) {
                    try { obj.geometry.boundsTree = new MeshBVH(obj.geometry, this.bvhOptions); } catch (e) { /* ignore */ }
                }
            });
            this.rocksGroup.traverse(obj => {
                if (obj.isMesh && obj.geometry && !obj.geometry.boundsTree) {
                    try { obj.geometry.boundsTree = new MeshBVH(obj.geometry, this.bvhOptions); } catch (e) { /* ignore */ }
                }   
            });
        } catch (e) { /* ignore */ }

        // Configure texture filtering / anisotropy now that renderer exists
        try {
            const renderer = this.app && this.app.renderer;
            const maxAniso = renderer && renderer.capabilities ? renderer.capabilities.getMaxAnisotropy() : 1;
            if (this.coralTexture) { this.coralTexture.anisotropy = maxAniso; this.coralTexture.minFilter = THREE.LinearMipMapLinearFilter; this.coralTexture.generateMipmaps = true; }
            if (this.scalesTexture) { this.scalesTexture.anisotropy = maxAniso; this.scalesTexture.minFilter = THREE.LinearMipMapLinearFilter; this.scalesTexture.generateMipmaps = true; }
            if (this.sandTexture) { this.sandTexture.anisotropy = maxAniso; this.sandTexture.minFilter = THREE.LinearMipMapLinearFilter; this.sandTexture.generateMipmaps = true; }
            if (this.sandNormal) { this.sandNormal.anisotropy = maxAniso; this.sandNormal.minFilter = THREE.LinearMipMapLinearFilter; this.sandNormal.generateMipmaps = true; }
            if (this.tvVideoTexture) { this.tvVideoTexture.anisotropy = Math.min(4, maxAniso); }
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
                            geom.boundsTree = new MeshBVH(geom, this.bvhOptions);
                        }
                    } catch (e) {
                        // ignore BVH build failures per mesh
                        return;
                    }
                    // create helper if not present; store both mesh and helper for collision queries
                    if (!this._bvhHelpers.has(obj.uuid)) {
                        try {
                            const helper = new MeshBVHHelper(obj, 10);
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

    // spawnRandomBubble() {
    //     // bubbles disabled
    // }

    spawnRandomRock() {
        // choose random x,z inside floor area
        const area = 8;
        const x = (Math.random() * 2 - 1) * area;
        const z = (Math.random() * 2 - 1) * area;
        const y = 0.05; // sit on plane
        
        // tiny rocks, varying sizes
        const size = 0.03 + Math.random() * 0.5;
        const rock = new MyRock({ size: size, detail: 1 });
        rock.position.set(x, y, z);
        // random rotation
        rock.rotation.x = Math.random() * Math.PI;
        rock.rotation.y = Math.random() * Math.PI;
        rock.rotation.z = Math.random() * Math.PI;
        
        // Don't apply shader - using procedural texture instead for shadow support
        // Shader version: rock.applyNoiseShader();
        
        // Enable shadows and build BVH for rock meshes
        rock.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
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
        const cx = (Math.random() * 2 - 1) * 6;
        const cz = (Math.random() * 2 - 1) * 6;
        const cy = 0; // sit on plane
        const size = 1.2 + Math.random() * 1.0;
        const complexity = 5 + Math.floor(Math.random() * 6); // 5..10
        const color = new THREE.Color().setHSL(0.02 + Math.random() * 0.25, 0.6, 0.5);
        const coral = new MyCoral({ size: size, complexity: complexity, color: color.getHex(), texture: this.coralTexture });
        coral.position.set(cx, cy, cz);
        // Enable shadows on all coral meshes (including LOD levels)
        coral.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });
        this.coralsGroup.add(coral);
        this.coralPool.push(coral);
        // update obstacle list so new coral is considered for collisions
        this.buildObstacleList();
    }

    spawnRandomStarfish() {
        // choose random x,z inside floor area (approx -6..6) and y slightly above plane
        const area = 6;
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
        let bubbleUpdateTime = 0;
        let bubbleSpawnTime = 0;
        let bubbleLegacyTime = 0;
        let flockTime = 0;
        let coralTime = 0;
        let submarineTime = 0;
        let submarineCollisionTime = 0;
        // compute delta once per frame for animated objects
        // when app.timePaused is true we pass delta = 0 so animations (bubbles, spawns, etc.) freeze
        const delta = (this.app && this.app.timePaused) ? 0 : this._clock.getDelta();
        const elapsed = (this.app && this.app.timePaused) ? this._clock.elapsedTime : this._clock.elapsedTime;

        // update animated caustics texture for seafloor (throttled)
        try {
            if (this._causticCtx && this.causticsTexture) {
                const nowMs = (typeof performance !== 'undefined') ? performance.now() : Date.now();
                if (!this._lastCausticUpdate) this._lastCausticUpdate = 0;
                if ((nowMs - this._lastCausticUpdate) >= this._causticUpdateIntervalMs) {
                    const t = nowMs * 0.0005;
                    const w = this._causticCanvas.width;
                    const h = this._causticCanvas.height;
                    const ctx = this._causticCtx;
                    // clear with dark base
                    ctx.fillStyle = '#111111';
                    ctx.fillRect(0, 0, w, h);
                    // draw caustic-like ripples using moving sine waves
                    for (let i = 0; i < 8; i++) {
                        ctx.strokeStyle = `rgba(200,220,255,${0.15 + (i % 3) * 0.08})`;
                        ctx.lineWidth = 2 + (i % 3);
                        ctx.beginPath();
                        for (let x = 0; x < w; x += 5) {
                            const y = h * 0.5 + Math.sin((x * 0.02) + t * (0.8 + i * 0.1) + i * 1.5) * 15;
                            if (x === 0) ctx.moveTo(x, y);
                            else ctx.lineTo(x, y);
                        }
                        ctx.stroke();
                    }
                    // add some moving circles for caustic shimmer
                    for (let i = 0; i < 4; i++) {
                        const cx = (Math.sin(t * (0.6 + i * 0.15)) * 0.5 + 0.5) * w;
                        const cy = (Math.cos(t * (0.5 + i * 0.12)) * 0.5 + 0.5) * h;
                        ctx.fillStyle = `rgba(200,220,255,${0.1})`;
                        ctx.beginPath();
                        ctx.arc(cx, cy, 30 + (i % 2) * 10, 0, Math.PI * 2);
                        ctx.fill();
                    }
                    this.causticsTexture.needsUpdate = true;
                    this._lastCausticUpdate = nowMs;
                }
            }
        } catch (e) {}

        // bubbles disabled: skip pool updates and spawns
        // const bubbleUpdateStart = now();
        // for (let i = 0; i < this.bubblePool.length; ++i) {
        //     const b = this.bubblePool[i];
        //     if (b) b.update(delta);
        // }
        // bubbleUpdateTime += now() - bubbleUpdateStart;

        // const bubbleSpawnStart = now();
        // this._spawnTimer += delta;
        // if (this._spawnTimer >= this.spawnInterval) {
        //     this._spawnTimer = 0;
        //     if (this.bubblePool.length < this.maxBubbles) {
        //         this.spawnRandomBubble();
        //     } else {
        //         if (Math.random() < 0.25) this.spawnRandomBubble();
        //     }
        // }
        // bubbleSpawnTime += now() - bubbleSpawnStart;

        // const bubbleLegacyStart = now();
        // if (this.bubble) {
        //     this.bubble.update(delta);
        // }
        // bubbleLegacyTime += now() - bubbleLegacyStart;

        // Update flock (boids) if present. This replaces the previous per-fish cluster/path logic.
        const flockStart = now();
        if (this.flock) {
            this.flock.update(delta);
        }
        flockTime += now() - flockStart;

        const coralStart = now();
        for (let i = 0; i < this.coralPool.length; ++i) {
            const c = this.coralPool[i];
            if (c) c.update(delta);
            
        }
        coralTime += now() - coralStart;

        // update hydrothermal vent shader time and LOD
        if (this.hydroVent) {
            this.hydroVent.update(elapsed);
            
            // Check distance for LOD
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

        // Update TV (antenna wobble animation)
        if (this.tv && typeof this.tv.update === 'function') {
            this.tv.update(delta);
        }


        // Update marine snow
        if (this.marineSnow) {
            this.marineSnow.update(delta);
        }
        // Update transient sand puffs so seabed clicks feel reactive
        for (let i = this.sandPuffs.length - 1; i >= 0; i--) {
            const puff = this.sandPuffs[i];
            if (puff) puff.update(delta);
            if (!puff || puff.isFinished) {
                if (puff) puff.dispose();
                this.sandPuffs.splice(i, 1);
            }
        }

        // Update submarine
        const submarineStart = now();
        if (this.submarine) {
            this.submarine.handleKeyboard(this.keysPressed);
            this.submarine.update(delta);
        }
        submarineTime += now() - submarineStart;

        // Submarine vs scene collisions: simple sphere-based approach
        const submarineCollisionStart = now();
        if (this.submarine && this.enableCollisions) {
            try {
                const sub = this.submarine;
                // Use only the submarine body for collision detection
                const collisionMesh = sub.body || sub;
                
                // Get bounding box in local space to preserve shape
                const localBox = new THREE.Box3().setFromBufferAttribute(collisionMesh.geometry.getAttribute('position'));
                const size = new THREE.Vector3();
                localBox.getSize(size);
                
                // Create ellipsoid dimensions (squashed sphere)
                const ellipsoidScale = new THREE.Vector3(
                    size.x * 0.5,  // width
                    size.y * 0.5,  // height
                    size.z * 0.5   // length
                );
                
                // Get submarine position and rotation
                const subPosition = new THREE.Vector3();
                sub.getWorldPosition(subPosition);
                const subRotation = new THREE.Quaternion();
                sub.getWorldQuaternion(subRotation);
                
                // Use ellipsoid collision by sampling multiple points
                const collisionMultiplier = 1.2;
                const ellipsoidRadii = new THREE.Vector3(
                    ellipsoidScale.x * collisionMultiplier,
                    ellipsoidScale.y * collisionMultiplier,
                    ellipsoidScale.z * collisionMultiplier
                );
                
                if (!localBox.isEmpty()) {
                    
                    // Collect scene meshes with BVH trees
                    const candidateMeshes = [];
                    const addMeshesFromGroup = (group) => {
                        if (!group) return;
                        group.traverse((m) => {
                            if (m && m.isMesh && m.geometry && m.geometry.boundsTree) {
                                candidateMeshes.push(m);
                            }
                        });
                    };
                    addMeshesFromGroup(this.coralsGroup);
                    addMeshesFromGroup(this.rocksGroup);
                    addMeshesFromGroup(this.terrainGroup);
                    
                    // Debug: log candidate meshes count occasionally
                    if (Math.random() < 0.1) { // 1% chance to log
                        console.log('Collision candidates:', candidateMeshes.length, 
                                    'corals:', this.coralsGroup.children.length);
                    }
                    
                    // Sample multiple points on the ellipsoid surface for collision detection
                    // Simplified for performance - more points at the front for forward movement
                    const samplePoints = [
                        // Center point (most important!)
                        new THREE.Vector3(0, 0, 0),
                        // Cardinal directions
                        new THREE.Vector3(ellipsoidRadii.x, 0, 0),  // right
                        new THREE.Vector3(-ellipsoidRadii.x, 0, 0), // left
                        new THREE.Vector3(0, ellipsoidRadii.y, 0),  // top
                        new THREE.Vector3(0, -ellipsoidRadii.y, 0), // bottom
                        new THREE.Vector3(0, 0, ellipsoidRadii.z),  // front (full)
                        new THREE.Vector3(0, 0, -ellipsoidRadii.z), // back
                        // Extra front coverage for forward movement
                        new THREE.Vector3(0, 0, ellipsoidRadii.z * 0.6),  // front mid
                        new THREE.Vector3(ellipsoidRadii.x * 0.5, 0, ellipsoidRadii.z * 0.8),  // front-right
                        new THREE.Vector3(-ellipsoidRadii.x * 0.5, 0, ellipsoidRadii.z * 0.8), // front-left
                        new THREE.Vector3(0, ellipsoidRadii.y * 0.5, ellipsoidRadii.z * 0.8),  // front-top
                        new THREE.Vector3(0, -ellipsoidRadii.y * 0.5, ellipsoidRadii.z * 0.8), // front-bottom
                    ];
                    
                    let totalPush = new THREE.Vector3();
                    let count = 0;
                    
                    // Test each sample point (rotated with submarine)
                    for (const localPoint of samplePoints) {
                        const worldPoint = localPoint.clone().applyQuaternion(subRotation).add(subPosition);
                        
                        // Larger radius for better collision detection with corals
                        const collisions = this.getBVHCollisions(worldPoint, 0.3, candidateMeshes);
                        
                        for (const c of collisions) {
                            // Skip collisions against submarine's own meshes
                            let m = c.mesh;
                            let p = m;
                            let isSelf = false;
                            while (p) {
                                if (p === sub) { isSelf = true; break; }
                                p = p.parent;
                            }
                            if (isSelf) continue;
                            
                            const dir = worldPoint.clone().sub(c.closest);
                            if (dir.lengthSq() === 0) dir.set((Math.random() - 0.5), 0.1, (Math.random() - 0.5));
                            dir.normalize();
                            
                            const pushStrength = Math.max(0.1, Math.min(0.5, c.penetration));
                            const push = dir.multiplyScalar(pushStrength);
                            totalPush.add(push);
                            count++;
                        }
                    }
                    
                    if (count > 0) {
                        totalPush.divideScalar(count);
                        sub.position.add(totalPush);
                        if (typeof sub.forwardSpeed === 'number') sub.forwardSpeed *= 0.92;
                        
                        const now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
                        if (!this._lastCollisionLog || (now - this._lastCollisionLog > 200)) {
                            console.log('Submarine collision: hits', count, 'push', totalPush.length().toFixed(3));
                            this._lastCollisionLog = now;
                        }
                    }
                    
                    // Update collision sphere helper visualization for submarine (as ellipsoid)
                    if (this.showCollisionSphere) {
                        if (!this._collisionSphereHelper) {
                            const geom = new THREE.SphereGeometry(1, 16, 12);
                            const mat = new THREE.MeshBasicMaterial({ 
                                color: 0x00ff00, 
                                wireframe: true, 
                                opacity: 0.5, 
                                transparent: true 
                            });
                            this._collisionSphereHelper = new THREE.Mesh(geom, mat);
                            this.app.scene.add(this._collisionSphereHelper);
                        }
                        // Position at submarine center
                        this._collisionSphereHelper.position.copy(subPosition);
                        // Set ellipsoid scale to match submarine dimensions (using same multiplier)
                        this._collisionSphereHelper.scale.set(
                            ellipsoidScale.x * collisionMultiplier,
                            ellipsoidScale.y * collisionMultiplier,
                            ellipsoidScale.z * collisionMultiplier
                        );
                        // Rotate with submarine
                        this._collisionSphereHelper.quaternion.copy(subRotation);
                        this._collisionSphereHelper.visible = true;
                        
                        // Also show collision spheres for obstacles (corals, rocks)
                        // Find which LOD level meshes are currently active/visible
                        const activeMeshes = new Map(); // mesh uuid -> mesh
                        
                        for (const mesh of candidateMeshes) {
                            // Check if this mesh is inside a LOD object
                            let parent = mesh.parent;
                            let isInLOD = false;
                            
                            while (parent) {
                                if (parent.isLOD) {
                                    // This mesh is inside a LOD, check if it's the visible one
                                    const visibleLODChild = parent.children.find(c => c.visible);
                                    if (visibleLODChild === mesh || (visibleLODChild && visibleLODChild.children.includes(mesh))) {
                                        activeMeshes.set(mesh.uuid, mesh);
                                    }
                                    isInLOD = true;
                                    break;
                                }
                                parent = parent.parent;
                            }
                            
                            // If not in LOD, just check direct visibility
                            if (!isInLOD && mesh.visible) {
                                activeMeshes.set(mesh.uuid, mesh);
                            }
                        }
                        
                        // Hide all helpers first
                        for (const helper of this._obstacleHelpers.values()) {
                            helper.visible = false;
                        }
                        
                        // Create/update helpers for active meshes only
                        for (const [uuid, mesh] of activeMeshes) {
                            let helper = this._obstacleHelpers.get(uuid);
                            if (!helper) {
                                const helperGeom = new THREE.SphereGeometry(1, 12, 8);
                                const helperMat = new THREE.MeshBasicMaterial({ 
                                    color: 0xff6600, 
                                    wireframe: true, 
                                    opacity: 0.4, 
                                    transparent: true 
                                });
                                helper = new THREE.Mesh(helperGeom, helperMat);
                                this._obstacleHelpers.set(uuid, helper);
                                this.app.scene.add(helper);
                            }
                            // Get bounding sphere for this specific mesh
                            const meshBox = new THREE.Box3().setFromObject(mesh);
                            const meshSphere = new THREE.Sphere();
                            meshBox.getBoundingSphere(meshSphere);
                            helper.position.copy(meshSphere.center);
                            helper.scale.setScalar(meshSphere.radius);
                            helper.visible = true;
                        }
                    } else {
                        // Hide submarine helper
                        if (this._collisionSphereHelper) {
                            this._collisionSphereHelper.visible = false;
                        }
                        // Hide obstacle helpers
                        for (const helper of this._obstacleHelpers.values()) {
                            helper.visible = false;
                        }
                    }
                }
            } catch (e) {
                // ignore collision errors
            }
        }
        submarineCollisionTime += now() - submarineCollisionStart;

        const totalTime = now() - frameStart;
        const perf = this._perfSamples;
        perf.frame++;
        perf.bubbleUpdate += bubbleUpdateTime;
        perf.bubbleSpawn += bubbleSpawnTime;
        perf.bubbleLegacy += bubbleLegacyTime;
        perf.flock += flockTime;
        perf.coral += coralTime;
        perf.submarine += submarineTime;
        perf.submarineCollision += submarineCollisionTime;
        perf.total += totalTime;
        if (perf.frame % 120 === 0) {
            const denom = perf.frame;
            console.info('[Perf][Contents]',
                'bubbles:', (perf.bubbleUpdate / denom).toFixed(3), 'ms',
                'spawn:', (perf.bubbleSpawn / denom).toFixed(3), 'ms',
                'legacy:', (perf.bubbleLegacy / denom).toFixed(3), 'ms',
                'flock:', (perf.flock / denom).toFixed(3), 'ms',
                'coral:', (perf.coral / denom).toFixed(3), 'ms',
                'sub:', (perf.submarine / denom).toFixed(3), 'ms',
                'subColl:', (perf.submarineCollision / denom).toFixed(3), 'ms',
                'total:', (perf.total / denom).toFixed(3), 'ms');
            perf.frame = 0;
            perf.bubbleUpdate = 0;
            perf.bubbleSpawn = 0;
            perf.bubbleLegacy = 0;
            perf.flock = 0;
            perf.coral = 0;
            perf.submarine = 0;
            perf.submarineCollision = 0;
            perf.total = 0;
        }

        // Update instanced coral transforms per-frame to support animation/swaying
        try {
            this._syncCoralInstancedTransforms();
        } catch (e) {}

        if (this.app.activeCameraName === 'Submarine' && this.submarine) {
            const rotY = this.submarine.rotation.y + this.submarine.periscopeGroup.rotation.y;
            const cosY = Math.cos(rotY);
            const sinY = Math.sin(rotY);

            const targetPos = this.submarine.position.clone().add(new THREE.Vector3(10*cosY, 0, -10*sinY));
            const SubPos = this.submarine.periscopeGroup.position.clone().add(this.submarine.position).add(new THREE.Vector3(cosY * 0.35, 0.7, -sinY * 0.35));

            this.app.camera.position.copy(SubPos);
            this.app.camera.lookAt(targetPos);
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
                // clicking plane shouldn't select arbitrary scene objects
                this._clearSelection();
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
                // Keep selection cleared and avoid material changes
                this._clearSelection();
                return;
            }

            // No relevant hits: clear selection
            this._clearSelection();
        } else {
            this._clearSelection();
        }
    }

    _setSelected(obj) {
        if (this._selected === obj) return;
        this._clearSelection();
        if (!obj) return;
        
        // If selecting a rock, disable its shader to show standard material
        if (obj.constructor.name === 'MyRock' && obj.disableShader) {
            obj.disableShader();
        }
        
        // highlight meshes under obj
        obj.traverse((o) => {
            if (o.isMesh) {
                if (!o.userData._prevMaterial) {
                    o.userData._prevMaterial = o.material;
                }
                try {
                    const mat = o.material.clone ? o.material.clone() : o.material;
                    if (mat && mat.emissive !== undefined) {
                        mat.emissive = (mat.emissive || new THREE.Color()).clone();
                        mat.emissive.setHex(0xff4444);
                    } else if (mat && mat.color) {
                        mat.color = mat.color.clone();
                        mat.color.lerp(new THREE.Color(0xff4444), 0.5);
                    }
                    o.material = mat;
                } catch (e) {
                    // fallback: do nothing
                }
            }
        });
        this._selected = obj;
    }

    _clearSelection() {
        if (!this._selected) return;
        this._selected.traverse((o) => {
            if (o.isMesh && o.userData && o.userData._prevMaterial) {
                try { o.material = o.userData._prevMaterial; } catch (e) {}
                delete o.userData._prevMaterial;
            }
        });
        
        // If deselecting a rock, re-enable its shader
        if (this._selected.constructor.name === 'MyRock' && this._selected.enableShader) {
            this._selected.enableShader();
        }
        
        this._selected = null;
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

    _findFreeTVPosition(range = 7, minDist = 1.6, maxAttempts = 40, extra = []) {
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
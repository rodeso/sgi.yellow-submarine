import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast, MeshBVHHelper, SAH, StaticGeometryGenerator } from '../lib/three-mesh-bvh/index.module.js';
import { MyRock } from './MyRock.js';
import { MyCoral } from './MyCoral.js';
import { MySubmarine } from './MySubmarine.js';
import { MyFlock } from './MyFlock.js';
import { MyCollisionManager } from './MyCollisionManager.js';
import { MyStarfish } from './MyStarfish.js';
import { MyTv } from './MyTv.js';
import { MyVent } from './MyVent.js';
import MySkySphere from './MySkySphere.js';
import MyWall from './MyWall.js';
import MyGlassWall from './MyGlassWall.js';
import MyWaterCeiling from './MyWaterCeiling.js';
import { MySandPuff } from './MySandPuff.js';
import { MyMarineSnow } from './MyMarineSnow.js';
import { MySandGenerator } from './MySandGenerator.js'; 
import MyBubbleSystem from './MyBubbleSystem.js';

/**
 * This class contains the contents of our application
 */
class MyContents  {

    /**
       constructs the object
       @param {MyApp} app The application object
    */ 
    constructor(app) {
        this.app = app;
        this.wireframe = false;
        this.enableBVH = true;
        this.showBVHHelper = false;
        this.enableCollisions = true;  

        // Scene graph groups for organization
        this.terrainGroup = new THREE.Group();
        this.rocksGroup = new THREE.Group();
        this.coralsGroup = new THREE.Group();
        this.starfishGroup = new THREE.Group();
        this.fishGroup = new THREE.Group();
        this.ventsGroup = new THREE.Group();
        this.bubblesGroup = new THREE.Group();
        this.sandPuffs = [];
        this.maxSandPuffs = 12;

        // Vent LOD settings
        this.ventLODDistance = 15.0;
        this.ventLODEnabled = true;
        this.ventLODStatus = "ON"

        // Marine snow
        this.marineSnow = null;
        this.bubbles = [];
        this.bubbleSpawnCooldown = 0.02; // seconds between bubble spawns while moving (faster)
        this._bubbleTimer = 0;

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

        // clock for per-frame delta used by animated objects
        this._clock = new THREE.Clock(); 

        // Raycaster and selection
        this.raycaster = new THREE.Raycaster();
        this.pointer = new THREE.Vector2();
        this._selected = null;
        // storage for BVH helpers (mesh.uuid -> { mesh, helper })
        this._bvhHelpers = new Map();
        
        // BVH build options (smaller leaves -> more detailed boxes)
        this.bvhOptions = { maxLeafTris: 15, strategy: SAH };
        
        // Helper: choose BVH build options per-mesh based on triangle count.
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

        // Create collision manager instance here so it's available to instance methods
        this.collisionManager = new MyCollisionManager(this.app, { bvhOptions: this.bvhOptions, getBVHOptionsForMesh: this._getBVHOptionsForMesh });

        // multiple fish
        this.fishPool = [];
        this.maxFish = 200;          // pool size
        this.initialFish = 5;       // spawn at init
        this.spawnFishInterval = 0.25;     // seconds between spawns (if using incremental spawning)

        this.coralPool = [];
        this.maxCorals = 50;

        this.starfishPool = [];
        this.maxStarfish = 15;

        this.rockPool = [];
        this.maxRocks = 50;  // current rock count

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
        this.sandTexture = MySandGenerator.generateSandTexture(512, 512);
        this.sandNormal = MySandGenerator.generateSandNormal(512, 512);
        this.sandDisplacement = MySandGenerator.generateSandDisplacement(512, 512);
        this.sandTexture.wrapS = THREE.RepeatWrapping;
        this.sandTexture.wrapT = THREE.RepeatWrapping;
        this.sandTexture.repeat.set(48, 48);
        this.sandNormal.wrapS = THREE.RepeatWrapping;
        this.sandNormal.wrapT = THREE.RepeatWrapping;
        this.sandNormal.repeat.set(48, 48);
        this.sandDisplacement.wrapS = THREE.RepeatWrapping;
        this.sandDisplacement.wrapT = THREE.RepeatWrapping;
        this.sandDisplacement.repeat.set(12, 12);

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
        // Delay VideoTexture creation until metadata is loaded
        this.tvVideoTexture = null;
        this.tvVideoElement.addEventListener('loadedmetadata', () => {
            try {
                this.tvVideoTexture = new THREE.VideoTexture(this.tvVideoElement);
                this.tvVideoTexture.minFilter = THREE.LinearFilter;
                this.tvVideoTexture.magFilter = THREE.LinearFilter;
                this.tvVideoTexture.format = THREE.RGBAFormat;
                this.tvVideoTexture.colorSpace = THREE.SRGBColorSpace;
                try { this.tvVideoTexture.generateMipmaps = false; } catch (e) {}
                
                if (this.tv) this.tv.setVideoTexture(this.tvVideoTexture);
                if (this.tv2) this.tv2.setVideoTexture(this.tvVideoTexture);
                
                this.tvVideoElement.play().catch(e => console.warn("Video autoplay blocked:", e));
            } catch (e) {
                console.error("Error creating video texture:", e);
            }
        });

        // plane related attributes (seafloor)
        this.diffusePlaneColor = "#e0c08a" 
        this.specularPlaneColor = "#8f7a55"
        this.planeShininess = 20

        this.planeMaterial = new THREE.MeshStandardMaterial( {
            color: this.diffusePlaneColor,
            map: this.sandTexture,
            normalMap: this.sandNormal,
            normalScale: new THREE.Vector2(0.5, 0.5),
            displacementMap: this.sandDisplacement,
            displacementScale: 0.6,
            displacementBias: -0.5 * 0.6,
            roughness: 0.85,
            metalness: 0.0,
            side: THREE.DoubleSide
        } );

    }
  
    /**
     * initializes the contents
     */
    init() {

        // Ambient light
        const ambientLight = new THREE.AmbientLight(0x2d4b96, 0.3); 
        ambientLight.visible = true;
        this.app.scene.add(ambientLight);

        // Skysphere
        this.sky = new MySkySphere({ textureURL: 'textures/skysphere.png', radius: 50, segments: 32, followCamera: false });
        this.sky.position.set(0, 10, 0);
        this.app.scene.add(this.sky);

        // Create a points-based bubble system (GPU-friendly)
        try {
            this.bubbleSystem = new MyBubbleSystem(this.app.scene, { maxParticles: 2000, size: 0.14 });
        } catch (e) { this.bubbleSystem = null; }

        // Sun light
        this.sunLight = new THREE.DirectionalLight(0x2d4b96, 15);
        this.sunLight.position.set(0, 20, 0);
        this.sunLight.target.position.set(0, 0, 0);
        this.sunLight.castShadow = true;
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
        // small bias to reduce shadow acne
        if (this.sunLight.shadow && this.sunLight.shadow.bias === undefined) this.sunLight.shadow.bias = -0.0005;
        this.app.scene.add(this.sunLight);
        this.app.scene.add(this.sunLight.target);


        // Create a Plane Mesh with basic material (floor)
        // add sufficient segments so displacement/normal details can bend the mesh locally
        let plane = new THREE.PlaneGeometry( 20, 20, 20, 20 );
        this.planeMesh = new THREE.Mesh( plane, this.planeMaterial );
        this.planeMesh.rotation.x = -Math.PI / 2;
        this.planeMesh.position.y = -0;
        this.planeMesh.receiveShadow = true;
        this.sandPuffFloorY = this.planeMesh.position.y;
        this.ground = this.planeMesh;
        this.terrainGroup.add(this.planeMesh);
        
        // Force BVH generation for the plane
        try {
            const opts = this._getBVHOptionsForMesh(this.planeMesh) || this.bvhOptions;
            this.planeMesh.geometry.boundsTree = new MeshBVH(this.planeMesh.geometry, opts);
        } catch (e) {}
        
        this.app.scene.add(this.terrainGroup);
        this.app.scene.add(this.starfishGroup);
        this.app.scene.add(this.rocksGroup);
        this.app.scene.add(this.coralsGroup);
        this.app.scene.add(this.fishGroup);
        this.app.scene.add(this.ventsGroup);

        const planeSize = 20; // matches PlaneGeometry(20,20)
        const half = planeSize / 2;
        const wallHeight = 13;
        const wallThickness = 0.2;
        const glassThickness = 0.05;
        // extend walls slightly below the plane to hide displaced terrain edges
        const extendDown = 1.0;
        const wallPosY = (wallHeight / 2) - extendDown;

        // -X wall (left) -- oriented along Z
        const leftWall = new MyWall({ width: wallThickness, height: wallHeight, thickness: planeSize, color: 0xffffff });
        leftWall.setPosition(-half - wallThickness / 2, wallPosY, 0);
        this.app.scene.add(leftWall);
        this.leftWall = leftWall;

        // Do not let the walls cast strong shadows into the aquarium interior
        // (we still want them to receive light so they look lit)
        if (leftWall.mesh) { leftWall.mesh.castShadow = false; leftWall.mesh.receiveShadow = true; }

        // +X wall (right) -- oriented along Z
        const rightWall = new MyWall({ width: wallThickness, height: wallHeight, thickness: planeSize, color: 0xffffff });
        rightWall.setPosition(half + wallThickness / 2, wallPosY, 0);
        this.app.scene.add(rightWall);
        this.rightWall = rightWall;
        if (rightWall.mesh) { rightWall.mesh.castShadow = false; rightWall.mesh.receiveShadow = true; }

        const backGlass = new MyGlassWall({ width: planeSize, height: wallHeight, thickness: glassThickness, color: 0x88ccee, opacity: 0.25 });
        backGlass.setPosition(0, wallPosY, -half - glassThickness / 2);
        this.app.scene.add(backGlass);
        this.backGlass = backGlass;
        // backGlass already has castShadow=false in its class, ensure it receives lighting
        if (backGlass.mesh) { backGlass.mesh.receiveShadow = true; }

        // +Z wall (front) -- oriented along X (regular wall, white)
        const frontWall = new MyWall({ width: planeSize, height: wallHeight, thickness: wallThickness, color: 0xffffff });
        frontWall.setPosition(0, wallPosY, half + wallThickness / 2);
        this.app.scene.add(frontWall);
        this.frontWall = frontWall;
        if (frontWall.mesh) { frontWall.mesh.castShadow = false; frontWall.mesh.receiveShadow = true; }

        // Create a water ceiling object (module handles shader and updates)
        try {
            // place ceiling slightly lower inside the aquarium
            const ceilingY = wallHeight - extendDown - 0.6; // lowered by ~1 unit
            this.waterCeiling = new MyWaterCeiling(this.app, { size: planeSize, segments: 128 });
            this.waterCeiling.addToScene(this.app.scene, ceilingY);
        } catch (e) {}

        // Spawn scene objects
        for (let i = 0; i < this.maxRocks; ++i) this.spawnRandomRock();
        for (let i = 0; i < this.maxCorals; ++i) this.spawnRandomCoral();
        for (let i = 0; i < this.maxStarfish; ++i) this.spawnRandomStarfish();


        // Create a flock using MyFlock which will manage fish movement and animation.
        // Plane is 20x20 (half-size 10) — ensure flock spawns and is contained within the aquarium
        // raise initial flock center Y so fish spawn and swim higher above the seafloor
        this.flock = new MyFlock({ app: this.app, count: this.maxFish, center: new THREE.Vector3(0, 4.0, 0), spawnRadius: 8.0, sceneBounds: 9.6, scalesTexture: this.scalesTexture });
        this.fishGroup.add(this.flock.group);

        // Add a hydrothermal vent
        // keep vents on the plane area (plane size 20 -> range +/-10)
        const ventPos = new THREE.Vector3((Math.random() * 2 - 1) * 9.0, 0.0, (Math.random() * 2 - 1) * 9.0);
        this.hydroVent = new MyVent({ count: 25000, radius: 0.35, height: 3.0, position: ventPos });
        this.ventsGroup.add(this.hydroVent);

        // Enable accelerated raycasting on Mesh objects (uses MeshBVH)
        try {
            THREE.Mesh.prototype.raycast = acceleratedRaycast;
        } catch (e) {}

        // install pointer event for interactive selection
        const canvas = this.app && this.app.renderer ? this.app.renderer.domElement : null;
        if (canvas) {
            canvas.addEventListener('pointerdown', this._onPointerDown.bind(this));
        }

        // Submarine
        this.submarine = new MySubmarine();
        this.submarine.app = this.app;
        this.submarine.traverse((child) => {
            if (child.isMesh) {
                // Check if this is a shield part (shield parts have renderOrder = 999)
                const isShieldPart = child.renderOrder === 999 || (this.submarine.shieldParts && this.submarine.shieldParts.includes(child));
                // Remove shadows for shield parts
                if (!isShieldPart) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                } else {
                    child.castShadow = false;
                    child.receiveShadow = false;
                }
            }
        });
        this.app.scene.add(this.submarine);

        // Marine Snow
        this.marineSnow = new MyMarineSnow({ 
            scene: this.app.scene,
            areaSize: 20,
            height: 12,
            floorY: 0,
            count: 800
        });

        // TVs
        const tvPlaced = [];
        const tvPos1 = this._findFreeTVPosition(8, 1.8, 50, tvPlaced);
        tvPlaced.push(tvPos1.clone());
        this.tv = new MyTv({ scale: 1.0 });
        this.tv.position.copy(tvPos1);
        this.tv.rotation.y = Math.random() * Math.PI * 2;
        this.tv.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
        this.app.scene.add(this.tv);
        
        // Second TV at random position
        const tvPos2 = this._findFreeTVPosition(8, 1.8, 50, tvPlaced);
        this.tv2 = new MyTv({ scale: 1.0 });
        this.tv2.position.copy(tvPos2);
        this.tv2.rotation.y = Math.random() * Math.PI * 2;
        this.tv2.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
        this.app.scene.add(this.tv2);
        
        if (this.tv && this.tvVideoTexture) this.tv.setVideoTexture(this.tvVideoTexture);
        if (this.tv2 && this.tvVideoTexture) this.tv2.setVideoTexture(this.tvVideoTexture);
 
        if (this.flock) this.flock.addAvoidTarget(this.submarine, 4.0, 4.0);


        // Build merged collider for the level (may be rebuilt later)
        this.rebuildLevelCollider();

        // Texture Filtering
        try {
            const renderer = this.app && this.app.renderer;
            const maxAniso = renderer && renderer.capabilities ? renderer.capabilities.getMaxAnisotropy() : 1;
            if (this.coralTexture) { this.coralTexture.anisotropy = maxAniso; this.coralTexture.minFilter = THREE.LinearMipMapLinearFilter; this.coralTexture.generateMipmaps = true; }
            if (this.scalesTexture) { this.scalesTexture.anisotropy = maxAniso; this.scalesTexture.minFilter = THREE.LinearMipMapLinearFilter; this.scalesTexture.generateMipmaps = true; }
            if (this.sandTexture) { this.sandTexture.anisotropy = maxAniso; this.sandTexture.minFilter = THREE.LinearFilter; this.sandTexture.generateMipmaps = false; }
            if (this.sandNormal) { this.sandNormal.anisotropy = maxAniso; this.sandNormal.minFilter = THREE.LinearFilter; this.sandNormal.generateMipmaps = false; }
            if (this.sandDisplacement) { this.sandDisplacement.anisotropy = maxAniso; this.sandDisplacement.minFilter = THREE.LinearFilter; this.sandDisplacement.generateMipmaps = false; }
            if (this.tvVideoTexture) { try { this.tvVideoTexture.anisotropy = Math.min(4, maxAniso); this.tvVideoTexture.generateMipmaps = false; } catch (e) {} }
            this.rocksGroup.traverse((obj) => {
                if (obj.isMesh && obj.material) {
                    if (obj.material.map) { obj.material.map.anisotropy = maxAniso; }
                    if (obj.material.bumpMap) { obj.material.bumpMap.anisotropy = maxAniso; }
                }
            });
        } catch (e) {}
    }

    _updateObstacles() { this.collisionManager.updateObstacles(); }
    getObstaclesNear(point, distance) { return this.collisionManager.getObstaclesNear(point, distance); }

    toggleFlockBVHHelper(visible) {
        if (!this.flock) return;
        this.flock.setBVHHelperVisible(visible, this.app.scene);
    }

    buildAllBVHHelpers(forceRebuild = false) {
        this.collisionManager.buildAllBVHHelpers(forceRebuild);
        if (this.flock) this.flock.createBVHHelper();
    }

    toggleAllBVHHelpers(visible) {
        this.collisionManager.toggleAllBVHHelpers(visible);
        if (this.flock) this.flock.setBVHHelperVisible(visible, this.app.scene);
    }

    clearAllBVHHelpers() {
        this.collisionManager.toggleAllBVHHelpers(false);
    }

    rebuildLevelCollider() {
        try {
            // Collect static scene roots (don't clone meshes) and let the
            // StaticGeometryGenerator apply each mesh.matrixWorld so positions
            // are generated in world-space. This avoids transform baking errors.
            const staticRoots = [];
            if (this.coralsGroup) staticRoots.push(this.coralsGroup);
            if (this.rocksGroup) staticRoots.push(this.rocksGroup);
            if (this.ventsGroup) staticRoots.push(this.ventsGroup);
            if (this.planeMesh) staticRoots.push(this.planeMesh);
            if (this.tv) staticRoots.push(this.tv);
            if (this.tv2) staticRoots.push(this.tv2);

            // include the room walls if present
            if (this.leftWall) staticRoots.push(this.leftWall);
            if (this.rightWall) staticRoots.push(this.rightWall);
            if (this.backGlass) staticRoots.push(this.backGlass);
            if (this.frontWall) staticRoots.push(this.frontWall);

            // Include water ceiling so the merged collider contains the top surface
            if (this.waterCeiling && this.waterCeiling.mesh) staticRoots.push(this.waterCeiling.mesh);
            // Ensure world matrices for roots are up-to-date
            staticRoots.forEach(r => r.updateMatrixWorld(true));

            // Temporarily force all meshes visible so StaticGeometryGenerator
            // (which uses traverseVisible) includes LOD children and other
            // potentially-hidden meshes. Restore visibility afterwards.
            const savedVis = [];
            staticRoots.forEach(root => {
                root.traverse(obj => {
                    if (obj) {
                        savedVis.push({ obj: obj, visible: obj.visible });
                        obj.visible = true;
                    }
                });
            });

            const staticGenerator = new StaticGeometryGenerator(staticRoots);
            staticGenerator.attributes = ['position'];
            const mergedGeometry = staticGenerator.generate();

            // Build BVH on merged geometry
            mergedGeometry.boundsTree = new MeshBVH(mergedGeometry, this.bvhOptions);

            // Create a non-rendering collider mesh used for collision queries and debugging
            const collider = new THREE.Mesh(mergedGeometry, new THREE.MeshBasicMaterial({ wireframe: true, opacity: 0.05, transparent: true }));
            collider.name = 'MergedLevelCollider';
            collider.visible = false; // default hidden; toggled by BVH helper controls

            // Clean up previous collider/helper if present
            try {
                if (this.collisionManager && this.collisionManager.levelCollider) {
                    const prev = this.collisionManager.levelCollider;
                    if (prev.parent) prev.parent.remove(prev);
                    if (this.collisionManager._bvhHelpers && this.collisionManager._bvhHelpers.has(prev.uuid)) {
                        const entry = this.collisionManager._bvhHelpers.get(prev.uuid);
                        if (entry && entry.helper && entry.helper.parent) entry.helper.parent.remove(entry.helper);
                        this.collisionManager._bvhHelpers.delete(prev.uuid);
                    }
                }
            } catch (e) {}

            // Add new collider to scene and register with collision manager
            this.app.scene.add(collider);
            if (this.collisionManager) {
                this.collisionManager.levelCollider = collider;
                try {
                    const helper = new MeshBVHHelper(collider, 7);
                    helper.visible = this.showBVHHelper;
                    if (!this.collisionManager._bvhHelpers) this.collisionManager._bvhHelpers = new Map();
                    this.collisionManager._bvhHelpers.set(collider.uuid, { mesh: collider, helper });
                    if (helper.visible) this.app.scene.add(helper);
                } catch (e) {}
            }
            // restore saved visibility
            try {
                for (const s of savedVis) {
                    if (s && s.obj) s.obj.visible = s.visible;
                }
            } catch (e) {}
        } catch (e) {
            console.warn('rebuildLevelCollider error:', e);
        }
    }

    spawnRandomRock() {
        const area = 9.5;
        const x = (Math.random() * 2 - 1) * area;
        const z = (Math.random() * 2 - 1) * area;
        const y = 0.05; 
        
        const size = 0.2 + Math.random() * 0.5;
        const rock = new MyRock({ size: size, detail: 1 });
        rock.position.set(x, y, z);
        rock.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
        
        rock.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                if (child.geometry && !child.geometry.boundsTree) {
                    try {
                        const opts = this._getBVHOptionsForMesh(child) || this.bvhOptions;
                        child.geometry.boundsTree = new MeshBVH(child.geometry, opts);
                    } catch (e) {}
                }
            }
        });

        this.rockPool.push(rock);
        this.rocksGroup.add(rock);
    }

    updateRockCount(newCount) {
        const currentCount = this.rockPool.length;
        if (newCount > currentCount) {
            for (let i = 0; i < newCount - currentCount; ++i) this.spawnRandomRock();
        } else if (newCount < currentCount) {
            const toRemove = currentCount - newCount;
            for (let i = 0; i < toRemove; ++i) {
                if (this.rockPool.length > 0) {
                    const rock = this.rockPool.pop();
                    if (rock.parent) rock.parent.remove(rock);
                }
            }
        }
        this.maxRocks = newCount;
        try { this.rebuildLevelCollider(); } catch (e) {}
    }

    updateRockShaderColors(adjustValue) {
        this.rocksGroup.traverse((obj) => {
            if (obj.isMesh && obj.material && obj.material.uniforms && obj.material.uniforms.colorAdjust) {
                obj.material.uniforms.colorAdjust.value = adjustValue;
            }
        });
    }

    updateCoralCount(newCount) {
        const currentCount = this.coralPool.length;
        if (newCount > currentCount) {
            for (let i = 0; i < newCount - currentCount; ++i) this.spawnRandomCoral();
        } else if (newCount < currentCount) {
            const toRemove = currentCount - newCount;
            for (let i = 0; i < toRemove; ++i) {
                if (this.coralPool.length > 0) {
                    const coral = this.coralPool.pop();
                    if (coral.parent) coral.parent.remove(coral);
                }
            }
        }
        this.maxCorals = newCount;
        try { this.rebuildLevelCollider(); } catch (e) {}
    }

    updateCoralSize(scale) {
        // Scale direct children of coralsGroup (individual coral objects)
        if (!this.coralsGroup) return;
        this.coralsGroup.traverse((obj) => {
            if (obj !== this.coralsGroup && obj.parent === this.coralsGroup) {
                obj.scale.setScalar(scale);
            }
        });
        try { this.rebuildLevelCollider(); } catch (e) {}
    }

    updateRockSize(scale) {
        // Scale direct children of rocksGroup (individual rock objects)
        if (!this.rocksGroup) return;
        this.rocksGroup.traverse((obj) => {
            if (obj !== this.rocksGroup && obj.parent === this.rocksGroup) {
                obj.scale.setScalar(scale);
            }
        });
        try { this.rebuildLevelCollider(); } catch (e) {}
    }

    spawnRandomCoral() {
        const cx = (Math.random() * 2 - 1) * 9.5;
        const cz = (Math.random() * 2 - 1) * 9.5;
        const cy = 0; 
        const size = 1.7 + Math.random() * 1.0;
        const complexity = 5 + Math.floor(Math.random() * 6);
        const color = new THREE.Color().setHSL(0.02 + Math.random() * 0.25, 0.6, 0.5);
        const coral = new MyCoral({ size: size, complexity: complexity, color: color.getHex(), texture: this.coralTexture });
        coral.app = this.app;
        coral.position.set(cx, cy, cz);
        coral.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                if (child.geometry && !child.geometry.boundsTree) {
                    try {
                        const opts = this._getBVHOptionsForMesh(child) || this.bvhOptions;
                        child.geometry.boundsTree = new MeshBVH(child.geometry, opts);
                    } catch (e) {}
                }
            }
        });
        this.coralsGroup.add(coral);
        this.coralPool.push(coral);
    }

    spawnRandomStarfish() {
        const area = 9.5;
        const x = (Math.random() * 2 - 1) * area;
        const z = (Math.random() * 2 - 1) * area;
        const y = 0.02 + Math.random() * 0.06;
        const basePos = new THREE.Vector3(x, y, z);
        if (this.starfishPool.length < this.maxStarfish) {
            const radius = 0.12 + Math.random() * 0.18;
            const thickness = 0.01 + Math.random() * 0.03;
            const detail = 12;
            const sf = new MyStarfish({ radius: radius, detail: detail, thickness: thickness, texture: this.coralTexture });
            sf.position.copy(basePos);
            sf.rotation.x = -Math.PI / 2;
            
            sf.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });
            
            this.starfishPool.push(sf);
            this.starfishGroup.add(sf);
        } else {
            const i = Math.floor(Math.random() * this.starfishPool.length);
            const s = this.starfishPool[i];
            s.position.copy(basePos);
            if (!s.parent) this.starfishGroup.add(s);
        }
    }
    
    updateDiffusePlaneColor(value) {
        this.diffusePlaneColor = value
        this.planeMaterial.color.set(this.diffusePlaneColor)
    }

    updateSpecularPlaneColor(value) {
        this.specularPlaneColor = value
        this.planeMaterial.specular.set(this.specularPlaneColor)
    }

    updatePlaneShininess(value) {
        this.planeShininess = value
        this.planeMaterial.shininess = this.planeShininess
    }
    
    updateWireframe(enabled) {
        this.app.scene.traverse((object) => {
            if (object.isMesh) {
                if (Array.isArray(object.material)) {
                    object.material.forEach((mat) => { mat.wireframe = enabled; });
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
     * */
    update() {
        const delta = (this.app && this.app.timePaused) ? 0 : this._clock.getDelta();
        const elapsed = (this.app && this.app.timePaused) ? this._clock.elapsedTime : this._clock.elapsedTime;

        // 1. Update Animations
        if (this.flock) this.flock.update(delta);

        for (let i = 0; i < this.coralPool.length; ++i) {
            if (this.coralPool[i]) this.coralPool[i].update(delta);
        }

        if (this.hydroVent) {
            this.hydroVent.update(elapsed);
            // Simple LOD check
            if (this.ventLODEnabled && this.app && this.app.camera) {
                const ventPos = new THREE.Vector3();
                this.hydroVent.getWorldPosition(ventPos);
                const dist = ventPos.distanceTo(this.app.camera.position);
                if (dist > this.ventLODDistance) {
                    this.hydroVent.setLOD('low');
                    this.ventLODStatus = "ON";
                } else {
                    this.hydroVent.setLOD('high');
                    this.ventLODStatus = "OFF";
                }
            }
        }

        if (this.marineSnow) this.marineSnow.update(delta);

        // Update points-based bubble system (GPU-friendly)
        if (this.bubbleSystem) this.bubbleSystem.update(delta);
        for (let i = this.sandPuffs.length - 1; i >= 0; i--) {
            const puff = this.sandPuffs[i];
            if (puff) puff.update(delta);
            if (!puff || puff.isFinished) {
                if (puff) puff.dispose();
                this.sandPuffs.splice(i, 1);
            }
        }

        // 2. Update Submarine Movement
        if (this.submarine) {
            // Track whether the user is actively moving the submarine
            const moving = !!(this.keysPressed['w'] || this.keysPressed['W'] ||
                              this.keysPressed['s'] || this.keysPressed['S'] ||
                              this.keysPressed['p'] || this.keysPressed['P'] ||
                              this.keysPressed['l'] || this.keysPressed['L']);

            this.submarine.handleKeyboard(this.keysPressed);
            this.submarine.update(delta);

            // Spawn bubbles behind the submarine while it's being moved by the user
            if (delta > 0 && moving) {
                this._bubbleTimer += delta;
                if (this._bubbleTimer >= this.bubbleSpawnCooldown) {
                    this._bubbleTimer = 0;

                    // spawn a jet/burst of bubbles via the bubble system
                    if (this.bubbleSystem) {
                        this.bubbleSystem.spawnJetFrom(this.submarine);
                    }
                }
            }
            
            // Check if submarine is above the hydrothermal vent
            if (this.hydroVent) {
                const ventPos = new THREE.Vector3();
                this.hydroVent.getWorldPosition(ventPos);
                const subPos = this.submarine.position;
                
                // Check horizontal distance (XZ plane)
                const dx = subPos.x - ventPos.x;
                const dz = subPos.z - ventPos.z;
                const horizontalDist = Math.sqrt(dx * dx + dz * dz);
                
                // Get vent radius and height
                const ventRadius = this.hydroVent.radius || 0.35;
                const towerHeight = this.hydroVent.height || 3.0;
                
                // Particles start at tower top and rise by uHeight (same as tower height)
                // So total particle column height is: tower top + particle rise height
                const particleRiseHeight = towerHeight; // particles rise same distance as tower height
                const particleTop = ventPos.y + towerHeight + particleRiseHeight;
                
                // Check if submarine is within vent radius horizontally
                if (horizontalDist < ventRadius * 3) {
                    // Check if submarine is within the particle column height
                    const subBottom = subPos.y - 0.5; // approximate submarine bottom
                    
                    // Only push if submarine is above tower but below particle top
                    if (subBottom > ventPos.y + towerHeight && subBottom < particleTop) {
                        // Apply upward force (same as pressing P key)
                        this.submarine.verticalSpeed += this.submarine.acceleration;
                        if (this.submarine.verticalSpeed > this.submarine.maxVerticalSpeed) {
                            this.submarine.verticalSpeed = this.submarine.maxVerticalSpeed;
                        }
                    }
                }
            }
        }
        if (this.sky && this.app && this.app.camera) {
            try { this.sky.update(this.app.camera); } catch (e) {}
        }
        // Update water ceiling object if present
        try {
            if (this.waterCeiling && typeof this.waterCeiling.update === 'function') {
                this.waterCeiling.update(delta);
            }
        } catch (e) {}

        // 3. Resolve Submarine Collisions using BVH shapecast
        if (this.submarine && this.enableCollisions) {
            try {
                const sub = this.submarine;
                // Use collision manager helper to compute capsule params (keeps logic centralized)
                const caps = (this.collisionManager && typeof this.collisionManager.computeCapsuleForObject === 'function') ?
                    this.collisionManager.computeCapsuleForObject(sub) : { radius: 0.5, length: 2.0 + 2 * 0.5 };
                this.collisionManager.resolveCollisions(sub, caps.radius, caps.length);

            } catch (e) { console.warn("Collision error:", e); }
        }

        // Camera Update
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

    _onPointerDown(event) {
        const rect = this.app.renderer.domElement.getBoundingClientRect();
        this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(this.pointer, this.app.camera);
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

            const isDescendantOf = (root, obj) => {
                while (obj) {
                    if (obj === root) return true;
                    obj = obj.parent;
                }
                return false;
            };

            let toggled = false;
            for (let i = 0; i < intersects.length; i++) {
                const obj = intersects[i].object;
                if (this.submarine && isDescendantOf(this.submarine, obj)) {
                    try {
                        if (typeof this.submarine.showShield === 'function') {
                            const prev = !!this.submarine._shieldEnabled;
                            this.submarine.showShield(!prev);
                            toggled = true;
                        }
                    } catch (e) {}
                    break;
                }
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
            const v = new THREE.Vector3();
            obj.getWorldPosition(v);
            candidates.push(v);
        };
        const pushGroupChildren = (group) => {
            if (!group) return;
            for (const c of group.children) {
                if (c && c.getWorldPosition) {
                    const v = new THREE.Vector3();
                    c.getWorldPosition(v);
                    candidates.push(v);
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
}

export { MyContents };
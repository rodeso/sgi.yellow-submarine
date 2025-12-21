import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast, MeshBVHHelper, SAH, StaticGeometryGenerator } from '../lib/three-mesh-bvh/index.module.js';
import { MyRock } from './MyRock.js';
// import { MyBubble } from './MyBubble.js'; // bubbles disabled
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
import { MySandPuff } from './MySandPuff.js';
import { MyMarineSnow } from './MyMarineSnow.js';
import { MySandGenerator } from './MySandGenerator.js'; 

/**
 * This class contains the contents of our application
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
        this.enableBVH = true; // Enabled by default now
        this.showBVHHelper = false;
        this.enableCollisions = true; // Enabled by default now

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
        this.maxStarfish = 30; // pool cap (we'll spawn 5 initially)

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

        // add an ambient light
        const ambientLight = new THREE.AmbientLight(0x2d4b96, 0.3); 
        ambientLight.visible = true;
        this.app.scene.add(ambientLight);

        // Skysphere
        this.sky = new MySkySphere({ textureURL: 'textures/skysphere.png', radius: 50, segments: 32, followCamera: false });
        this.sky.position.set(0, 10, 0);
        this.app.scene.add(this.sky);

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
        if (this.sunLight.shadow && this.sunLight.shadow.bias === undefined) this.sunLight.shadow.bias = -0.0005;
        this.app.scene.add(this.sunLight);
        this.app.scene.add(this.sunLight.target);


        // Seafloor Plane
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
        } catch (e) {
            console.warn("Failed to build BVH for plane:", e);
        }
        
        this.app.scene.add(this.terrainGroup);
        this.app.scene.add(this.starfishGroup);
        this.app.scene.add(this.rocksGroup);
        this.app.scene.add(this.coralsGroup);
        this.app.scene.add(this.fishGroup);
        this.app.scene.add(this.ventsGroup);

        const planeSize = 20; 
        const half = planeSize / 2;
        const wallHeight = 13;
        const wallThickness = 0.2;
        const glassThickness = 0.05;
        const extendDown = 1.0;
        const wallPosY = (wallHeight / 2) - extendDown;

        // Walls
        const leftWall = new MyWall({ width: wallThickness, height: wallHeight, thickness: planeSize, color: 0xffffff });
        leftWall.setPosition(-half - wallThickness / 2, wallPosY, 0);
        this.app.scene.add(leftWall);
        if (leftWall.mesh) { leftWall.mesh.castShadow = false; leftWall.mesh.receiveShadow = true; }

        const rightWall = new MyWall({ width: wallThickness, height: wallHeight, thickness: planeSize, color: 0xffffff });
        rightWall.setPosition(half + wallThickness / 2, wallPosY, 0);
        this.app.scene.add(rightWall);
        if (rightWall.mesh) { rightWall.mesh.castShadow = false; rightWall.mesh.receiveShadow = true; }

        const backGlass = new MyGlassWall({ width: planeSize, height: wallHeight, thickness: glassThickness, color: 0x88ccee, opacity: 0.25 });
        backGlass.setPosition(0, wallPosY, -half - glassThickness / 2);
        this.app.scene.add(backGlass);
        if (backGlass.mesh) { backGlass.mesh.receiveShadow = true; }

        const frontWall = new MyWall({ width: planeSize, height: wallHeight, thickness: wallThickness, color: 0xffffff });
        frontWall.setPosition(0, wallPosY, half + wallThickness / 2);
        this.app.scene.add(frontWall);
        if (frontWall.mesh) { frontWall.mesh.castShadow = false; frontWall.mesh.receiveShadow = true; }

        // Spawn scene objects
        for (let i = 0; i < this.maxRocks; ++i) {
            this.spawnRandomRock();
        }
        for (let i = 0; i < this.maxCorals; ++i) {
            this.spawnRandomCoral();
        }
        for (let i = 0; i < 15; ++i) this.spawnRandomStarfish();

        // Flock
        this.flock = new MyFlock({ app: this.app, count: this.maxFish, center: new THREE.Vector3(0, 4.0, 0), spawnRadius: 8.0, sceneBounds: 9.6, scalesTexture: this.scalesTexture });
        this.fishGroup.add(this.flock.group);

        // Vent
        const ventPos = new THREE.Vector3((Math.random() * 2 - 1) * 9.0, 0.0, (Math.random() * 2 - 1) * 9.0);
        this.hydroVent = new MyVent({ count: 25000, radius: 0.35, height: 5.0, position: ventPos });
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
            // Build BVH for vent rocks
            rock.traverse(c => {
                 if(c.isMesh && c.geometry) {
                    const opts = this._getBVHOptionsForMesh(c) || this.bvhOptions;
                    c.geometry.boundsTree = new MeshBVH(c.geometry, opts);
                 }
            });
            this.rocksGroup.add(rock);
        }
        this.ventsGroup.add(this.hydroVent);

        // Accelerated Raycasting
        try {
            THREE.Mesh.prototype.raycast = acceleratedRaycast;
        } catch (e) { }

        const canvas = this.app && this.app.renderer ? this.app.renderer.domElement : null;
        if (canvas) {
            canvas.addEventListener('pointerdown', this._onPointerDown.bind(this));
        }

        // Submarine
        this.submarine = new MySubmarine();
        this.submarine.app = this.app;
        this.submarine.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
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
        
        const tvPos2 = this._findFreeTVPosition(10, 1.8, 50, tvPlaced);
        this.tv2 = new MyTv({ scale: 1.0 });
        this.tv2.position.copy(tvPos2);
        this.tv2.rotation.y = Math.random() * Math.PI * 2;
        this.tv2.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
        this.app.scene.add(this.tv2);
        
        if (this.tv && this.tvVideoTexture) this.tv.setVideoTexture(this.tvVideoTexture);
        if (this.tv2 && this.tvVideoTexture) this.tv2.setVideoTexture(this.tvVideoTexture);
 
        if (this.flock) this.flock.addAvoidTarget(this.submarine, 4.0, 4.0);


        // Build a single merged BVH collider for static geometry using StaticGeometryGenerator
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
            // include the room walls if present (local variables declared earlier)
            try { if (typeof leftWall !== 'undefined' && leftWall) staticRoots.push(leftWall); } catch (e) {}
            try { if (typeof rightWall !== 'undefined' && rightWall) staticRoots.push(rightWall); } catch (e) {}
            try { if (typeof backGlass !== 'undefined' && backGlass) staticRoots.push(backGlass); } catch (e) {}
            try { if (typeof frontWall !== 'undefined' && frontWall) staticRoots.push(frontWall); } catch (e) {}

            // Ensure world matrices for roots are up-to-date
            staticRoots.forEach(r => { try { r.updateMatrixWorld(true); } catch (e) {} });

            try {
                // Diagnostic: list a few roots and their world positions
                const rootsSample = staticRoots.map((r, i) => { const p = new THREE.Vector3(); try { r.getWorldPosition(p); } catch (e) {} return { i, type: r.type, worldPos: p.toArray() }; });
                console.log('StaticRoots count:', staticRoots.length, 'sample:', rootsSample.slice(0,8));
            } catch (e) { /* ignore */ }

            const staticGenerator = new StaticGeometryGenerator(staticRoots);
            staticGenerator.attributes = ['position'];
            const mergedGeometry = staticGenerator.generate();

            try {
                // Diagnostic: merged geometry stats
                const posAttr = mergedGeometry.getAttribute && mergedGeometry.getAttribute('position');
                const triCount = mergedGeometry.index ? mergedGeometry.index.count / 3 : (posAttr ? posAttr.count / 3 : 0);
                console.log('Merged geometry vertices:', posAttr ? posAttr.count : 0, 'triangles:', triCount);
            } catch (e) { /* ignore */ }

            // Diagnostic logging: print bounding box and a few vertex positions
            try {
                mergedGeometry.computeBoundingBox && mergedGeometry.computeBoundingBox();
                mergedGeometry.computeBoundingSphere && mergedGeometry.computeBoundingSphere();
                const bb = mergedGeometry.boundingBox;
                const bs = mergedGeometry.boundingSphere;
                console.log('Merged collider boundingBox:', bb ? bb.min.toArray().concat(bb.max.toArray()) : null);
                console.log('Merged collider boundingSphere:', bs ? {center: bs.center.toArray(), radius: bs.radius} : null);
                const posAttr = mergedGeometry.getAttribute && mergedGeometry.getAttribute('position');
                if (posAttr && posAttr.count) {
                    const samples = Math.min(5, posAttr.count);
                    const samplePositions = [];
                    for (let i = 0; i < samples; ++i) {
                        samplePositions.push([posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)]);
                    }
                    console.log('Merged collider sample positions:', samplePositions);
                }
            } catch (e) { console.warn('Failed to log merged geometry diagnostics', e); }

            // Build BVH on merged geometry
            try {
                mergedGeometry.boundsTree = new MeshBVH(mergedGeometry, this.bvhOptions);
            } catch (e) {
                console.warn('Failed to build merged BVH collider:', e);
            }

            // Create a non-rendering collider mesh used for collision queries and debugging
            const collider = new THREE.Mesh(mergedGeometry, new THREE.MeshBasicMaterial({ wireframe: true, opacity: 0.05, transparent: true }));
            collider.name = 'MergedLevelCollider';
            collider.visible = false; // default hidden; toggled by BVH helper controls
            this.app.scene.add(collider);

            // Register collider with collision manager so collision queries can use it
            try {
                if (this.collisionManager) {
                    this.collisionManager.levelCollider = collider;
                    // also add to bvh helper map so helpers/visibility toggles work
                    try {
                        const helper = new MeshBVHHelper(collider, 7);
                        helper.visible = this.showBVHHelper;
                        this.collisionManager._bvhHelpers.set(collider.uuid, { mesh: collider, helper });
                        if (helper.visible) this.app.scene.add(helper);
                    } catch (e) {
                        // ignore helper creation errors
                    }
                }
            } catch (e) { /* ignore */ }
        } catch (e) { /* ignore */ }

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
        } catch (e) { /* ignore */ }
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
                    } catch (e) { /* ignore */ }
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
    }

    updateRockShaderColors(adjustValue) {
        this.rocksGroup.traverse((obj) => {
            if (obj.isMesh && obj.material && obj.material.uniforms && obj.material.uniforms.colorAdjust) {
                obj.material.uniforms.colorAdjust.value = adjustValue;
            }
        });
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
                    } catch (e) { /* ignore */ }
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
        const now = () => (typeof performance !== 'undefined') ? performance.now() : Date.now();
        const frameStart = now();
        let flockTime = 0, coralTime = 0, ventTime = 0, marineSnowTime = 0, submarineTime = 0, submarineCollisionTime = 0;

        const delta = (this.app && this.app.timePaused) ? 0 : this._clock.getDelta();
        const elapsed = (this.app && this.app.timePaused) ? this._clock.elapsedTime : this._clock.elapsedTime;

        // 1. Update Animations
        const flockStart = now();
        if (this.flock) this.flock.update(delta);
        flockTime = now() - flockStart;

        const coralStart = now();
        for (let i = 0; i < this.coralPool.length; ++i) {
            if (this.coralPool[i]) this.coralPool[i].update(delta);
        }
        coralTime = now() - coralStart;

        const ventStart = now();
        if (this.hydroVent) {
            this.hydroVent.update(elapsed);
            // Simple LOD check
            if (this.bubbleLODEnabled && this.app && this.app.camera) {
                const ventWorldPos = new THREE.Vector3();
                this.hydroVent.getWorldPosition(ventWorldPos);
                const dist = ventWorldPos.distanceTo(this.app.camera.position);
                if (dist > this.bubbleLODDistance) {
                    this.hydroVent.setLOD('low');
                    this.bubbleLODStatus = 'ON (Low Detail)';
                } else {
                    this.hydroVent.setLOD('high');
                    this.bubbleLODStatus = 'OFF (High Detail)';
                }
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

        // 2. Update Submarine Movement
        const submarineStart = now();
        if (this.submarine) {
            this.submarine.handleKeyboard(this.keysPressed);
            this.submarine.update(delta);
        }
        if (this.sky && this.app && this.app.camera) {
            try { this.sky.update(this.app.camera); } catch (e) {}
        }
        submarineTime = now() - submarineStart;

        // 3. Resolve Submarine Collisions using BVH shapecast
        const submarineCollisionStart = now();
        if (this.submarine && this.enableCollisions) {
            try {
                const sub = this.submarine;
                const subWorldPos = new THREE.Vector3();
                sub.getWorldPosition(subWorldPos);
                
                // Broadphase: Gather candidates near the submarine
                const broadphaseRadius = 3.0; // Check objects within 3 units
                const candidateMeshes = [];
                
                const addMeshesFromGroup = (group) => {
                    if (!group) return;
                    group.traverse((m) => {
                        if (m && m.isMesh && m.geometry && m.geometry.boundsTree) {
                            if (m === this.planeMesh) return; // Handle plane separately below
                            
                            // Check distance
                            const meshPos = new THREE.Vector3();
                            m.getWorldPosition(meshPos);
                            let meshRadius = 1.0;
                            if (m.geometry.boundingSphere) {
                                const s = new THREE.Vector3();
                                m.getWorldScale(s);
                                meshRadius = m.geometry.boundingSphere.radius * Math.max(s.x, s.y, s.z);
                            }
                            
                            if (subWorldPos.distanceTo(meshPos) < (broadphaseRadius + meshRadius)) {
                                candidateMeshes.push(m);
                            }
                        }
                    });
                };

                addMeshesFromGroup(this.coralsGroup);
                addMeshesFromGroup(this.rocksGroup);
                
                // Add Terrain/Plane if low enough
                if (this.planeMesh && this.planeMesh.geometry && this.planeMesh.geometry.boundsTree) {
                    // Always check floor if we are near y=0
                    if (subWorldPos.y < 3.0) {
                        candidateMeshes.push(this.planeMesh);
                    }
                }
                
                // Add TVs
                if (this.tv) {
                    this.tv.traverse(m => {
                         if(m.isMesh && m.geometry && m.geometry.boundsTree && subWorldPos.distanceTo(m.getWorldPosition(new THREE.Vector3())) < 3) 
                            candidateMeshes.push(m);
                    });
                }
                if (this.tv2) {
                    this.tv2.traverse(m => {
                         if(m.isMesh && m.geometry && m.geometry.boundsTree && subWorldPos.distanceTo(m.getWorldPosition(new THREE.Vector3())) < 3) 
                            candidateMeshes.push(m);
                    });
                }

                // If we have a merged level collider, use it as the single candidate
                // so shapecast queries run against the merged BVH (includes walls).
                // Otherwise fall back to the collected individual candidate meshes.
                const colliderCandidate = (this.collisionManager && this.collisionManager.levelCollider) ? this.collisionManager.levelCollider : null;
                const meshesToUse = colliderCandidate ? [ colliderCandidate ] : candidateMeshes;

                // Call the collision manager to resolve overlaps
                // Assume submarine radius approx 1
                this.collisionManager.resolveCollisions(sub, 1.4, meshesToUse);

            } catch (e) { console.warn("Collision error:", e); }
        }
        submarineCollisionTime = now() - submarineCollisionStart;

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

        // Performance logging
        const totalTime = now() - frameStart;
        const perf = this._perfSamples;
        perf.frame++;
        perf.flock += flockTime;
        perf.coral += coralTime;
        perf.vent += ventTime;
        perf.marineSnow += marineSnowTime;
        perf.submarine += submarineTime;
        perf.submarineCollision += submarineCollisionTime;
        perf.total += totalTime;
        if (perf.frame % 120 === 0) {
            const denom = perf.frame;
            // console.info('[Perf] Sub Collision:', (perf.submarineCollision / denom).toFixed(3), 'ms');
            perf.frame = 0;
            perf.flock = 0;
            perf.coral = 0;
            perf.vent = 0;
            perf.marineSnow = 0;
            perf.submarine = 0;
            perf.submarineCollision = 0;
            perf.total = 0;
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
                    } catch (e) { /* ignore */ }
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
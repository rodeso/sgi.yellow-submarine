import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast, MeshBVHHelper } from '../lib/three-mesh-bvh/index.module.js';
import { MyAxis } from './MyAxis.js';
import { MyRock } from './MyRock.js';
import { MyBubble } from './MyBubble.js';
import { MyCoral } from './MyCoral.js';
import { MySubmarine } from './MySubmarine.js';
import { MyFlock } from './MyFlock.js';
import { MyStarfish } from './MyStarfish.js';
import { MyTv } from './MyTv.js';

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
        this.axis = null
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

        // logging throttle for debug output (seconds)
        this._logTimer = 0;
        this._logInterval = 0.5;
        // track real time for logging so logs can appear even when animations are paused
        this._lastLogTime = (typeof performance !== 'undefined') ? performance.now() : Date.now();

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
        this.showCollisionSpheres = false;
        this._collisionSpheres = new Map();
        this._lastCollisionLog = 0;

        // multiple bubbles
        this.bubblePool = [];           // array of MyBubble instances
        this.maxBubbles = 20;          // pool size
        this.initialBubbles = 10;       // spawn at init
        this.spawnInterval = 0.25;     // seconds between spawns (if using incremental spawning)
        this._spawnTimer = 0;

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

        // bubble holder
        this.bubble = null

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


        const textureLoader = new THREE.TextureLoader();

        // load small textures (expected 128..1024 sizes)
        this.coralTexture = null;
        this.scalesTexture = null;
        try { this.coralTexture = textureLoader.load('textures/coral.png'); } catch (e) { this.coralTexture = null; }
        try { this.scalesTexture = textureLoader.load('textures/scales.png'); } catch (e) { this.scalesTexture = null; }

        // seafloor textures (sand) - procedurally generated
        this.sandTexture = this._generateSandTexture(4096, 4096);
        this.sandNormal = this._generateSandNormal(4096, 4096);
        this.sandDisplacement = this._generateSandDisplacement(4096, 4096);
        this.sandTexture.wrapS = THREE.RepeatWrapping;
        this.sandTexture.wrapT = THREE.RepeatWrapping;
        this.sandTexture.repeat.set(6, 6);
        this.sandNormal.wrapS = THREE.RepeatWrapping;
        this.sandNormal.wrapT = THREE.RepeatWrapping;
        this.sandNormal.repeat.set(6, 6);
        this.sandDisplacement.wrapS = THREE.RepeatWrapping;
        this.sandDisplacement.wrapT = THREE.RepeatWrapping;
        this.sandDisplacement.repeat.set(6, 6);

        // Video texture for TV only (sea.mp4)
        this.tvVideoElement = document.createElement('video');
        this.tvVideoElement.src = 'textures/sea.mp4';
        this.tvVideoElement.crossOrigin = 'anonymous';
        this.tvVideoElement.loop = true;
        this.tvVideoElement.muted = true;
        this.tvVideoElement.playsInline = true;
        this.tvVideoElement.autoplay = true;
        this.tvVideoTexture = new THREE.VideoTexture(this.tvVideoElement);
        this.tvVideoTexture.minFilter = THREE.LinearFilter;
        this.tvVideoTexture.magFilter = THREE.LinearFilter;
        this.tvVideoTexture.format = THREE.RGBFormat;
        this.tvVideoTexture.generateMipmaps = false;

        // Start video playback
        this.tvVideoElement.play().catch(() => {
            console.log('Video autoplay blocked; user interaction required.');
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
            displacementBias: 0.0,
            roughness: 0.8,
            metalness: 0.0,
            side: THREE.DoubleSide
        } );

    }
    /**
     * initializes the contents
     */
    init() {
       
        // create once 
        if (this.axis === null) {
            // create and attach the axis to the scene
            this.axis = new MyAxis(this)
            this.app.scene.add(this.axis)
        }

        // add an ambient light
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6); // white ambient, 60% intensity
        this.app.scene.add(ambientLight);

        // hemisphere light to simulate sky (cool) and ground (warm) contribution
        const hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x444444, 0.25); // skyBlue / dark ground
        this.app.scene.add(hemiLight);

        // strong directional "sun" light to create daytime feel with shadows
        const sunLight = new THREE.DirectionalLight(0xffffff, 1.4); // stronger than default
        sunLight.position.set(10, 20, 10);
        sunLight.target.position.set(0, 0, 0);
        sunLight.castShadow = true;
        // configure shadow map for reasonable quality
        sunLight.shadow.mapSize.width = 2048;
        sunLight.shadow.mapSize.height = 2048;
        const d = 15;
        sunLight.shadow.camera.left = -d;
        sunLight.shadow.camera.right = d;
        sunLight.shadow.camera.top = d;
        sunLight.shadow.camera.bottom = -d;
        sunLight.shadow.camera.near = 1;
        sunLight.shadow.camera.far = 100;
        // add to scene (target is already set above)
        this.app.scene.add(sunLight);
        this.app.scene.add(sunLight.target);


        // add a spot light (exposed as this.spotLight so GUI can control it)
        this.spotLight = new THREE.SpotLight( 0xffffff );
        this.spotLight.intensity = 15;
        this.spotLight.distance = 20;
        this.spotLight.angle = Math.PI / 4;
        this.spotLight.penumbra = 0;
        this.spotLight.decay = 0;
        this.spotLight.position.set(5,10,2);
        this.spotLight.target.position.set(1,0,1);
        this.spotLight.visible = false; // Disabled by default
        // ensure target is part of scene so moving it has effect
        this.app.scene.add( this.spotLight.target );
        this.app.scene.add( this.spotLight );

        // helper to visualize spotlight cone
        this.spotLightHelper = new THREE.SpotLightHelper( this.spotLight );
        this.spotLightHelper.visible = false; // Hide helper by default
        this.app.scene.add( this.spotLightHelper )

        // Create a Plane Mesh with basic material (floor/background)
        // add sufficient segments so displacement/normal details can bend the mesh locally
        let plane = new THREE.PlaneGeometry( 20, 20, 200, 200 );
        this.planeMesh = new THREE.Mesh( plane, this.planeMaterial );
        this.planeMesh.rotation.x = -Math.PI / 2;
        this.planeMesh.position.y = -0;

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
        this.app.scene.add(this.bubblesGroup);

        // spawn many small rocks scattered around the scene
        for (let i = 0; i < this.maxRocks; ++i) {
            this.spawnRandomRock();
        }

        for (let i = 0; i < this.maxCorals; ++i) {
            this.spawnRandomCoral();
        }

        // spawn 5 starfish randomly using tessellated textured geometry
        for (let i = 0; i < 5; ++i) this.spawnRandomStarfish();

        // Apply a Perlin-noise shader to the first coral to add subtle organic variation
        try {
            if (this.coralsGroup.children.length > 0) {
                const first = this.coralsGroup.children[0];
                if (first && typeof first.applyNoiseShader === 'function') first.applyNoiseShader();
            }
        } catch (e) {}

        // create an initial set of bubbles at random positions
        for (let i = 0; i < this.initialBubbles; ++i) {
            this.spawnRandomBubble();
        }

        // Create a flock using MyFlock which will manage fish movement and animation.
        this.flock = new MyFlock({ app: this.app, count: this.maxFish, center: new THREE.Vector3(0, 1.2, 0), spawnRadius: 3.0 });
        this.fishGroup.add(this.flock.group);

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
        this.app.scene.add(this.submarine);

        // Create two retro diving-helmet TVs with video texture at random positions
        this.tv = new MyTv({ scale: 1.0 });
        const randomX1 = (Math.random() * 2 - 1) * 7;  // -7 to 7
        const randomZ1 = (Math.random() * 2 - 1) * 7;  // -7 to 7
        const randomRotation1 = Math.random() * Math.PI * 2;  // Random rotation
        this.tv.position.set(randomX1, 0, randomZ1);
        this.tv.rotation.y = randomRotation1;
        this.app.scene.add(this.tv);
        
        // Second TV at random position
        this.tv2 = new MyTv({ scale: 1.0 });
        const randomX2 = (Math.random() * 2 - 1) * 7;  // -7 to 7
        const randomZ2 = (Math.random() * 2 - 1) * 7;  // -7 to 7
        const randomRotation2 = Math.random() * Math.PI * 2;  // Random rotation
        this.tv2.position.set(randomX2, 0, randomZ2);
        this.tv2.rotation.y = randomRotation2;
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

                // Build BVH for static geometries (submarine and corals) so picking is accelerated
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
                } catch (e) {
                    // ignore BVH build failures
                }
                if (this.axis) this.axis.visible = true;
    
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
                } catch (e) {}

            console.log('MyContents initialized: spawned', this.fishPool.length, 'fish');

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

            // Toggle axis visibility so clicks won't hit it when hidden
            toggleAxisVisible(visible) {
                if (this.axis) this.axis.visible = visible;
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

    spawnRandomBubble() {
        // choose random x,z inside floor area (approx -8..8)
        const area = 8;
        const x = (Math.random() * 2 - 1) * area;
        const z = (Math.random() * 2 - 1) * area;
        const y = Math.random() * 0.6 + 0.05; // start a bit above ground

        const basePos = new THREE.Vector3(x, y, z);
        const speed = 0.3 + Math.random() * 0.7;   // 0.3 .. 1.0
        const wobble = 0.02 + Math.random() * 0.12; // 0.02 .. 0.14
        const maxY = 3.5 + Math.random() * 3.0;    // 3.5 .. 6.5

        if (this.bubblePool.length < this.maxBubbles) {
            const bubble = new MyBubble({
                radius: 0.03 + Math.random() * 0.06,
                speed: speed,
                wobble: wobble,
                basePos: basePos,
                maxY: maxY
            });
            // ensure internal consistency
            bubble.position.copy(basePos);
            if (bubble.basePos) bubble.basePos.copy(basePos);
            if (bubble._basePos) bubble._basePos = basePos.clone();

            this.bubblePool.push(bubble);
            this.bubblesGroup.add(bubble);
        } else {
            // reuse a random bubble from pool: reset it
            const i = Math.floor(Math.random() * this.bubblePool.length);
            const b = this.bubblePool[i];
            b.reset(basePos, { speed: speed, wobble: wobble, maxY: maxY, phase: Math.random() * Math.PI * 2 });
            // also ensure public basePos stays in sync
            if (b.basePos) b.basePos.copy(basePos);
            if (b._basePos) b._basePos.copy(basePos);
            b.position.copy(basePos);
            if (!b.parent) this.app.scene.add(b);
        }
    }

    // Build simple visual spheres for obstacles to help debug collisions
    buildObstacleVisuals() {
        // remove existing
        for (const s of this._collisionSpheres.values()) {
            if (s.parent) s.parent.remove(s);
        }
        this._collisionSpheres.clear();
        for (const o of this._obstacles) {
            try {
                const geom = new THREE.SphereGeometry(1, 12, 8);
                const mat = new THREE.MeshBasicMaterial({ color: 0xff4444, wireframe: true, opacity: 0.6, transparent: true });
                const m = new THREE.Mesh(geom, mat);
                m.scale.setScalar(o.radius || 1);
                m.position.copy(o.center);
                this._collisionSpheres.set(o.obj.uuid, m);
                this.app.scene.add(m);
            } catch (e) {}
        }
    }

    // Update visuals positions and scale
    _updateObstacleVisuals() {
        for (const o of this._obstacles) {
            const sph = this._collisionSpheres.get(o.obj.uuid);
            if (sph) {
                sph.position.copy(o.center);
                sph.scale.setScalar(o.radius || 1);
            }
        }
    }



    spawnRandomRock() {
        // choose random x,z inside floor area
        const area = 8;
        const x = (Math.random() * 2 - 1) * area;
        const z = (Math.random() * 2 - 1) * area;
        const y = 0.05; // sit on plane
        
        // tiny rocks, varying sizes
        const size = 0.03 + Math.random() * 0.08;
        const rock = new MyRock({ size: size, detail: 1 });
        rock.position.set(x, y, z);
        // random rotation
        rock.rotation.x = Math.random() * Math.PI;
        rock.rotation.y = Math.random() * Math.PI;
        rock.rotation.z = Math.random() * Math.PI;
        
        // Apply Perlin noise shader for organic color variation
        try {
            if (typeof rock.applyNoiseShader === 'function') {
                rock.applyNoiseShader();
            }
        } catch (e) {}
        
        this.rockPool.push(rock);
        this.rocksGroup.add(rock);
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

    spawnRandomCoral() {
        const cx = (Math.random() * 2 - 1) * 6;
        const cz = (Math.random() * 2 - 1) * 6;
        const cy = 0; // sit on plane
        const size = 1.2 + Math.random() * 1.0;
        const complexity = 5 + Math.floor(Math.random() * 6); // 5..10
        const color = new THREE.Color().setHSL(0.02 + Math.random() * 0.25, 0.6, 0.5);
        const coral = new MyCoral({ size: size, complexity: complexity, color: color.getHex(), texture: this.coralTexture });
        coral.position.set(cx, cy, cz);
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
        // compute delta once per frame for animated objects
        // when app.timePaused is true we pass delta = 0 so animations (bubbles, spawns, etc.) freeze
        const delta = (this.app && this.app.timePaused) ? 0 : this._clock.getDelta();

        // update animated caustics texture for seafloor
        try {
            if (this._causticCtx && this.causticsTexture) {
                const t = ((typeof performance !== 'undefined') ? performance.now() : Date.now()) * 0.0005;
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
            }
        } catch (e) {}

        // update bubble animation for pool
        for (let i = 0; i < this.bubblePool.length; ++i) {
            const b = this.bubblePool[i];
            if (b) b.update(delta);
        }

        // spawn new bubbles over time until pool full
        this._spawnTimer += delta;
        if (this._spawnTimer >= this.spawnInterval) {
            this._spawnTimer = 0;
            if (this.bubblePool.length < this.maxBubbles) {
                this.spawnRandomBubble();
            } else {
                // optionally respawn one randomly to keep variety
                if (Math.random() < 0.25) this.spawnRandomBubble();
            }
        }

        // update legacy single bubble if present
        if (this.bubble) {
            this.bubble.update(delta);
        }

        // Update flock (boids) if present. This replaces the previous per-fish cluster/path logic.
        if (this.flock) {
            this.flock.update(delta);
        }

        for (let i = 0; i < this.coralPool.length; ++i) {
            const c = this.coralPool[i];
            if (c) c.update(delta);
            
        }

        // Update TV (antenna wobble animation)
        if (this.tv && typeof this.tv.update === 'function') {
            this.tv.update(delta);
        }

        // Update submarine
        if (this.submarine) {
            this.submarine.handleKeyboard(this.keysPressed);
            this.submarine.update(delta);
        }

        // Submarine vs scene BVH collisions: if enabled, test submarine bounding sphere
        if (this.submarine && this.enableCollisions) {
            try {
                // diagnostic: ensure we have BVH helpers built
                try {
                    const nowDiag = (typeof performance !== 'undefined') ? performance.now() : Date.now();
                    if ((this._lastCollisionLog || 0) === 0 || (nowDiag - (this._lastCollisionLog || 0) > 1000)) {
                        const helperCount = this._bvhHelpers ? this._bvhHelpers.size : 0;
                        if (!helperCount) console.log('Diagnostics: no BVH helpers built. Run "Show All BVH Helpers" in GUI to build BVHs.');
                        this._lastCollisionLog = nowDiag;
                    }
                } catch (e) {}
                const sub = this.submarine;
                const box = new THREE.Box3().setFromObject(sub);
                if (!box.isEmpty()) {
                    const sphere = new THREE.Sphere();
                    box.getBoundingSphere(sphere);
                    // diagnostic: log sphere info occasionally if no collisions
                    try {
                        const nowDiag2 = (typeof performance !== 'undefined') ? performance.now() : Date.now();
                        if ((nowDiag2 - (this._lastCollisionLog || 0) > 2000)) {
                            console.log('Diagnostics: submarine sphere center', sphere.center.toArray(), 'radius', sphere.radius.toFixed(3), 'BVH helpers', this._bvhHelpers ? this._bvhHelpers.size : 0);
                            this._lastCollisionLog = nowDiag2;
                        }
                    } catch (e) {}
                    // query BVH triangles near submarine
                    // Only consider static scene geometry (corals, rocks, terrain) so fish/bubbles don't move the sub
                    const candidateMeshes = [];
                    try {
                        const addMeshesFromGroup = (group) => {
                            if (!group) return;
                            group.traverse((m) => {
                                if (m && m.isMesh && m.geometry && m.geometry.boundsTree) candidateMeshes.push(m);
                            });
                        };
                        addMeshesFromGroup(this.coralsGroup);
                        addMeshesFromGroup(this.rocksGroup);
                        addMeshesFromGroup(this.terrainGroup);
                    } catch (e) {}
                    const collisions = this.getBVHCollisions(sphere.center, sphere.radius + 0.01, candidateMeshes);
                    if (!collisions || collisions.length === 0) {
                        // occasionally inform that query returned no hits (rate-limited above)
                    }
                    let totalPush = new THREE.Vector3();
                    let count = 0;
                    const hitObjects = new Set();
                    for (const c of collisions) {
                        // skip collisions against submarine's own meshes
                        let m = c.mesh;
                        let p = m;
                        let isSelf = false;
                        while (p) {
                            if (p === sub) { isSelf = true; break; }
                            p = p.parent;
                        }
                        if (isSelf) continue;
                        // record the hit top-level object for logging
                        hitObjects.add(m.name || m.uuid);
                        const dir = sphere.center.clone().sub(c.closest);
                        if (dir.lengthSq() === 0) dir.set((Math.random() - 0.5), 0.1, (Math.random() - 0.5));
                        dir.normalize();
                        // reduce repulsion strength for submarine so it feels solid but not easily pushed
                        const pushStrength = Math.max(0.15, Math.min(0.8, c.penetration));
                        const push = dir.multiplyScalar(pushStrength * 0.8);
                        totalPush.add(push);
                        count++;
                    }
                    if (count > 0) {
                        totalPush.divideScalar(count);
                        // apply position correction and gently reduce forward speed briefly
                        sub.position.add(totalPush);
                        if (typeof sub.forwardSpeed === 'number') sub.forwardSpeed *= 0.9;
                        const now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
                        if (!this._lastCollisionLog || (now - this._lastCollisionLog > 200)) {
                            // log each unique hit object
                            for (const name of hitObjects) {
                                console.log('Submarine hit object:', name);
                            }
                            console.log('Submarine collision: corrected by', totalPush.length().toFixed(3));
                            this._lastCollisionLog = now;
                        }
                    }
                }
            } catch (e) {
                // ignore collision errors
            }
        }

        // update obstacle visuals if requested
        if (this.showCollisionSpheres) {
            this._updateObstacleVisuals();
        }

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
        const intersects = this.raycaster.intersectObjects(this.app.scene.children, true);
        if (intersects && intersects.length > 0) {
            let picked = intersects[0].object;
            // climb up to find a meaningful top-level object that is direct child of flock.group or coralsGroup or rocksGroup or submarine
            while (picked && picked.parent && picked.parent !== this.flock.group && picked.parent !== this.fishGroup && picked.parent !== this.coralsGroup && picked.parent !== this.rocksGroup && picked.parent !== this.app.scene) {
                picked = picked.parent;
            }
            if (!picked) picked = intersects[0].object;
            this._setSelected(picked);
        } else {
            this._clearSelection();
        }
    }

    _setSelected(obj) {
        if (this._selected === obj) return;
        this._clearSelection();
        if (!obj) return;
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
        this._selected = null;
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
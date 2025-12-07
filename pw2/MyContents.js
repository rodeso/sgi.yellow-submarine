import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast, MeshBVHHelper } from '../lib/three-mesh-bvh/index.module.js';
import { MyAxis } from './MyAxis.js';
import { MyRock } from './MyRock.js';
import { MyBubble } from './MyBubble.js';
import { MyCoral } from './MyCoral.js';
import { MySubmarine } from './MySubmarine.js';
import { MyFlock } from './MyFlock.js';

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
        this.fishGroup = new THREE.Group();
        this.bubblesGroup = new THREE.Group();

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


        

        // plane related attributes
        this.diffusePlaneColor = "#808080"  // Changed to pure red
        this.specularPlaneColor = "#442211"  // Warm brown for wooden floor specular highlights
        this.planeShininess = 100

        this.planeMaterial = new THREE.MeshPhongMaterial( {
            color: this.diffusePlaneColor,
            specular: this.specularPlaneColor,
            shininess: this.planeShininess,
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
        let plane = new THREE.PlaneGeometry( 20, 20 );
        this.planeMesh = new THREE.Mesh( plane, this.planeMaterial );
        this.planeMesh.rotation.x = -Math.PI / 2;
        this.planeMesh.position.y = -0;

        // add plane to terrain group so it's organized
        this.terrainGroup.add(this.planeMesh);
        
        this.app.scene.add(this.terrainGroup);

        // add other groups to scene
        this.app.scene.add(this.rocksGroup);
        this.app.scene.add(this.coralsGroup);
        this.app.scene.add(this.fishGroup);
        this.app.scene.add(this.bubblesGroup);

        // create and add a rock to the scene
        const rock = new MyRock({ size: 0.5, detail: 0, rockTexture: this.rockTexture });
        rock.position.set(1, 0.2, 1);
        this.rocksGroup.add(rock);

        for (let i = 0; i < this.maxCorals; ++i) {
            this.spawnRandomCoral();
        }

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
        // Apply animated canvas texture to submarine body if available
        try {
            if (this.videoTexture && this.submarine && this.submarine.body && this.submarine.body.material) {
                this.submarine.body.material.map = this.videoTexture;
                this.submarine.body.material.needsUpdate = true;
            }
        } catch (e) {}
 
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
                    if (this.videoTexture) { this.videoTexture.anisotropy = Math.min(4, maxAniso); this.videoTexture.generateMipmaps = true; }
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

        // update animated canvas (video-like) texture
        try {
            if (this._videoCtx && this.videoTexture) {
                const t = ((typeof performance !== 'undefined') ? performance.now() : Date.now()) * 0.001;
                const w = this._videoCanvas.width;
                const h = this._videoCanvas.height;
                const ctx = this._videoCtx;
                // clear
                ctx.fillStyle = '#0b2b3a';
                ctx.fillRect(0, 0, w, h);
                // moving gradient bands
                for (let i = 0; i < 6; i++) {
                    const x = (Math.sin(t * (0.5 + i * 0.25) + i) * 0.5 + 0.5) * w;
                    ctx.fillStyle = `rgba(${50 + i*20},${80 + i*10},${120 + i*8},0.2)`;
                    ctx.fillRect((x % w) - w, 0, w * 0.6, h);
                }
                // add subtle moving circles
                for (let i = 0; i < 8; i++) {
                    const cx = (Math.sin(t * (0.8 + i * 0.12) + i * 1.3) * 0.5 + 0.5) * w;
                    const cy = (Math.cos(t * (0.6 + i * 0.08) + i * 0.7) * 0.5 + 0.5) * h;
                    ctx.beginPath(); ctx.arc(cx, cy, 20 + (i % 3) * 8, 0, Math.PI * 2); ctx.fillStyle = `rgba(200,220,255,${0.03 + (i%3)*0.02})`; ctx.fill();
                }
                this.videoTexture.needsUpdate = true;
            }
        } catch (e) {}

        // update bubble animation for pool
        const bubbleUpdateStart = now();
        for (let i = 0; i < this.bubblePool.length; ++i) {
            const b = this.bubblePool[i];
            if (b) b.update(delta);
        }
        bubbleUpdateTime += now() - bubbleUpdateStart;

        // spawn new bubbles over time until pool full
        const bubbleSpawnStart = now();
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
        bubbleSpawnTime += now() - bubbleSpawnStart;

        // update legacy single bubble if present
        const bubbleLegacyStart = now();
        if (this.bubble) {
            this.bubble.update(delta);
        }
        bubbleLegacyTime += now() - bubbleLegacyStart;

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


}

export { MyContents };
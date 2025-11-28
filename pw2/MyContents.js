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

        // clock for per-frame delta used by bubbles / animated objects
        this._clock = new THREE.Clock(); 

        // Raycaster and selection
        this.raycaster = new THREE.Raycaster();
        this.pointer = new THREE.Vector2();
        this._selected = null;
        // storage for BVH helpers (mesh.uuid -> helper)
        this._bvhHelpers = new Map();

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
 
        // register submarine as a danger target so flock will avoid it
        if (this.flock) this.flock.addAvoidTarget(this.submarine, 4.0, 4.0);

                // Build BVH for static geometries (submarine and corals) so picking is accelerated
                try {
                    if (this.submarine) {
                        this.submarine.traverse(obj => {
                            if (obj.isMesh && obj.geometry && !obj.geometry.boundsTree) {
                                try { obj.geometry.boundsTree = new MeshBVH(obj.geometry); } catch (e) { /* ignore */ }
                            }
                        });
                    }
                    this.coralsGroup.traverse(obj => {
                        if (obj.isMesh && obj.geometry && !obj.geometry.boundsTree) {
                            try { obj.geometry.boundsTree = new MeshBVH(obj.geometry); } catch (e) { /* ignore */ }
                        }
                    });
                } catch (e) {
                    // ignore BVH build failures
                }
                // ensure axis visible flag
                if (this.axis) this.axis.visible = true;
    
        console.log('MyContents initialized: spawned', this.fishPool.length, 'fish');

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
                            geom.boundsTree = new MeshBVH(geom);
                        }
                    } catch (e) {
                        // ignore BVH build failures per mesh
                        return;
                    }
                    // create helper if not present
                    if (!this._bvhHelpers.has(obj.uuid)) {
                        try {
                            const helper = new MeshBVHHelper(obj, 10);
                            helper.visible = this.showBVHHelper;
                            this._bvhHelpers.set(obj.uuid, helper);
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
                    // ensure flock helper visible
                    if (this.flock) this.flock.setBVHHelperVisible(true, this.app.scene);
                } else {
                    // hide all helpers (do not remove to allow quick re-show)
                    for (const helper of this._bvhHelpers.values()) {
                        try { helper.visible = false; } catch (e) {}
                    }
                    if (this.flock) this.flock.setBVHHelperVisible(false, this.app.scene);
                }
            }

            // Remove and dispose all BVH helpers
            clearAllBVHHelpers() {
                for (const [uuid, helper] of this._bvhHelpers.entries()) {
                    if (helper.parent) helper.parent.remove(helper);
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
        const coral = new MyCoral({ size: size, complexity: complexity, color: color.getHex() });
        coral.position.set(cx, cy, cz);
        this.coralsGroup.add(coral);
        this.coralPool.push(coral);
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

        // Update submarine
        if (this.submarine) {
            this.submarine.handleKeyboard(this.keysPressed);
            this.submarine.update(delta);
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
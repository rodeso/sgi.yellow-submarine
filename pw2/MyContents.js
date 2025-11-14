import * as THREE from 'three';
import { MyAxis } from './MyAxis.js';
import { MyRock } from './MyRock.js';
import { MyBubble } from './MyBubble.js';
import { MyFish } from './MyFish.js';
import { MyCoral } from './MyCoral.js';
import { MySubmarine } from './MySubmarine.js';

/**
 *  This class contains the contents of out application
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

        // multiple bubbles
        this.bubblePool = [];           // array of MyBubble instances
        this.maxBubbles = 20;          // pool size
        this.initialBubbles = 10;       // spawn at init
        this.spawnInterval = 0.25;     // seconds between spawns (if using incremental spawning)
        this._spawnTimer = 0;

        // multiple fish
        this.fishPool = [];
        this.maxFish = 100;          // pool size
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

        // spawn fishes until pool reaches maxFish; spawnRandomFish may create clusters of multiple fishes
        while (this.fishPool.length < this.maxFish) {
            this.spawnRandomFish();
        }

        // Create and add submarine
        this.submarine = new MySubmarine();
        this.app.scene.add(this.submarine);
    
        console.log('MyContents initialized: spawned', this.fishPool.length, 'fish');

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

    spawnRandomFish() {
        // choose random x,z inside floor area (approx -8..8)
        const area = 8;
        const x = (Math.random() * 2 - 1) * area;
        const z = (Math.random() * 2 - 1) * area;
        const y = Math.random() * 2 + 0.5; // above ground

        const basePos = new THREE.Vector3(x, y, z);

        // randomize overall size (scale) and derive body/tail proportions from it
        const size = 0.06 + Math.random() * 0.30; // 0.06 .. 0.36
        const bodyLength = Math.max(0.25, size * 0.9);
        const bodyWidth  = Math.max(0.06, size * 0.9);
        const bodyHeight = Math.max(0.06, size * 1.4);
        const tailLength = Math.max(0.12, size * 2.2);
        const tailWidth  = Math.max(0.04, size * 0.45);
        const tailHeight = Math.max(0.06, size * 0.75);

        // Most fishes are spawned as clusters sharing a common path and characteristics.
        const remaining = Math.max(0, this.maxFish - this.fishPool.length);
        // Determine whether to spawn a cluster: prefer clusters when many slots remain
        const preferCluster = remaining >= 6; // if room for at least 6, prefer cluster
        const clusterChance = preferCluster ? 0.9 : 0.6; // high chance to create cluster
        if (remaining > 1 && Math.random() < clusterChance) {
            // cluster size between 6 and up to min(20, remaining)
            const minCluster = 6;
            const maxCluster = Math.min(20, remaining);
            let clusterSize;
            if (maxCluster <= minCluster) {
                clusterSize = Math.max(2, maxCluster);
            } else {
                const extra = maxCluster - minCluster;
                clusterSize = minCluster + Math.floor(Math.random() * (extra + 1));
            }
            clusterSize = Math.max(2, Math.min(clusterSize, remaining));
            const cluster = new THREE.Group();
            cluster.name = 'FishCluster';
            // Shared cluster characteristics
            const clusterSpeed = 0.6 + Math.random() * 1.4; // shared speed
            const clusterSizeScale = size; // base size for cluster fishes
            const clusterColor = new THREE.Color(Math.random(), Math.random(), Math.random());
            // create a single shared path for the cluster
            // First, create member offsets so we can shrink the area where the shared path is generated.
            const memberOffsets = [];
            let maxOffX = 0, maxOffY = 0, maxOffZ = 0;
            for (let ci = 0; ci < clusterSize; ci++) {
                const off = new THREE.Vector3((Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.5);
                memberOffsets.push(off);
                maxOffX = Math.max(maxOffX, Math.abs(off.x));
                maxOffY = Math.max(maxOffY, Math.abs(off.y));
                maxOffZ = Math.max(maxOffZ, Math.abs(off.z));
            }

            const keyCount = 5 + Math.floor(Math.random() * 4); // 5..8 keyframes for smoother motion
            const pts = [];
            let t = 0;
            const pathRadius = 1.0 + Math.random() * 4.0;
            // plane bounds (plane size 20 -> half 10). leave small margin
            const half = 9.5;
            const minY = 0.05;
            const maxY = 4.0;

            // reduce usable area for path generation using the cluster path radius (not single-fish size)
            // this ensures the shared path stays inside the plane even if the cluster itself is wide
            const reducedHalfX = Math.max(0.1, half - pathRadius);
            const reducedHalfZ = Math.max(0.1, half - pathRadius);
            const reducedMinY = Math.min(maxY - 0.1, minY + maxOffY);
            const reducedMaxY = Math.max(reducedMinY + 0.1, maxY - maxOffY);

            for (let k = 0; k < keyCount; k++) {
                const angle = Math.random() * Math.PI * 2;
                const r = pathRadius * (0.4 + Math.random() * 0.8);
                let px = basePos.x + Math.cos(angle) * r;
                let pz = basePos.z + Math.sin(angle) * r;
                // clamp to reduced plane bounds so the path stays safely inside when member offsets are applied
                px = Math.max(-reducedHalfX, Math.min(reducedHalfX, px));
                pz = Math.max(-reducedHalfZ, Math.min(reducedHalfZ, pz));
                let py = basePos.y + (Math.random() - 0.5) * 1.2;
                py = Math.max(reducedMinY, Math.min(reducedMaxY, py));
                t += 2.0 + Math.random() * 3.0;
                pts.push({ pos: new THREE.Vector3(px, py, pz), t: t });
            }

            // create fishes inside the cluster using the precomputed offsets so they are close but not identical
            for (let ci = 0; ci < clusterSize; ci++) {
                const offset = memberOffsets[ci];
                const fBase = basePos.clone().add(offset);
                // clamp cluster members to stay inside plane bounds (full bounds)
                const halfB = 9.5;
                const minYB = 0.05;
                const maxYB = 4.0;
                fBase.x = Math.max(-halfB, Math.min(halfB, fBase.x));
                fBase.z = Math.max(-halfB, Math.min(halfB, fBase.z));
                fBase.y = Math.max(minYB, Math.min(maxYB, fBase.y));

                const fish = new MyFish({
                    size: clusterSizeScale * (0.8 + Math.random() * 0.4),
                    color: clusterColor.clone().multiplyScalar(0.8 + Math.random() * 0.4),
                    radius: 1 + Math.random() * 3,
                    speed: clusterSpeed,
                    basePos: fBase,
                    bodyLength: bodyLength,
                    bodyWidth: bodyWidth,
                    bodyHeight: bodyHeight,
                    tailLength: tailLength,
                    tailWidth: tailWidth,
                    tailHeight: tailHeight,
                    phase: Math.random() * Math.PI * 2
                });
                cluster.add(fish);
                this.fishPool.push(fish);
                // compute explicit offset relative to first path point so setPath uses it exactly
                const explicitOffset = fBase.clone().sub(pts[0].pos);
                fish.setPath(pts, { loop: true, followOrientation: true, offset: explicitOffset });
            }
            this.fishGroup.add(cluster);
            if (!this._fishClusters) this._fishClusters = [];
            this._fishClusters.push({ group: cluster, path: pts });
            return;
        }

        const fish = new MyFish({
            size: size,
            color: new THREE.Color(Math.random(), Math.random(), Math.random()),
            radius: 1 + Math.random() * 3,
            speed: 0.5 + Math.random() * 1.5,
            basePos: basePos,
            bodyLength: bodyLength,
            bodyWidth: bodyWidth,
            bodyHeight: bodyHeight,
            tailLength: tailLength,
            tailWidth: tailWidth,
            tailHeight: tailHeight,
            phase: Math.random() * Math.PI * 2
        });
    this.fishGroup.add(fish);
    this.fishPool.push(fish);
            // create a unique random path for this fish
        const keyCount = 4 + Math.floor(Math.random() * 4); // 4..7 keyframes
        const pts = [];
        let t = 0;
        const radius2 = 1.0 + Math.random() * 3.0;
        const half = 9.5;
        const minY = 0.05;
        const maxY = 4.0;
        // reduce single-fish path generation area slightly so keyframes don't sit exactly on plane edges
        const margin = 0.5;
        const effectiveHalf = Math.max(0.1, half - margin);
        for (let k = 0; k < keyCount; k++) {
            const angle = Math.random() * Math.PI * 2;
            const r = radius2 * (0.3 + Math.random() * 0.9);
            let px = basePos.x + Math.cos(angle) * r;
            let pz = basePos.z + Math.sin(angle) * r;
            px = Math.max(-effectiveHalf, Math.min(effectiveHalf, px));
            pz = Math.max(-effectiveHalf, Math.min(effectiveHalf, pz));
            let py = basePos.y + (Math.random() - 0.5) * 1.0; // small vertical variance
            py = Math.max(minY, Math.min(maxY, py));
            t += 2.0 + Math.random() * 3.0; // segment durations 2..5s
            pts.push({ pos: new THREE.Vector3(px, py, pz), t: t });
        }
        // pass path with explicit offset so the fish's path offset matches the spawn placement
        const explicitOffset = fish.position.clone().sub(pts[0].pos);
        fish.setPath(pts, { loop: true, followOrientation: true, offset: explicitOffset });
    }

    // count fish LODs and update each fish for the frame
    // returns { lowPolyCount, fullCount }
    _countFishLODAndUpdate(delta) {
        let lowPolyCount = 0;
        let fullCount = 0;
        for (let i = 0; i < this.fishPool.length; ++i) {
            const f = this.fishPool[i];
            if (f) f.update(delta);
            const lodTag = this._getFishLODTag(f);
            if (lodTag === 'low') lowPolyCount++;
            else if (lodTag === 'full') fullCount++;
        }
        return { lowPolyCount, fullCount };
    }

    // Throttled log helper for fish LOD summary
    _logFishLODSummary(lowPolyCount, fullCount) {
        const now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
        if ((now - this._lastLogTime) / 1000 >= this._logInterval) {
            this._lastLogTime = now;
            const total = lowPolyCount + fullCount;
            console.log(`Fish LOD summary — total: ${total}, low-poly: ${lowPolyCount}, full: ${fullCount}`);
        }
    }

    // return LOD tag string for a fish ('low'|'full'|null)
    _getFishLODTag(f) {
        if (!f) return null;
        // Prefer to read LOD tag from visible LOD child if present
        if (f.lod && Array.isArray(f.lod.children) && f.lod.children.length > 0) {
            const visibleChild = f.lod.children.find(c => c.visible || c.userData._active);
            if (visibleChild && visibleChild.userData && visibleChild.userData.lod) {
                return visibleChild.userData.lod;
            }
        }
        // Fallback to convenience mesh userData
        if (f.mesh && f.mesh.userData && f.mesh.userData.lod) return f.mesh.userData.lod;
        return null;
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

        // update fish animation (keep the per-fish update loop here) and produce LOD counts
        let lowPolyCount = 0;
        let fullCount = 0;
        for (let i = 0; i < this.fishPool.length; ++i) {
            const f = this.fishPool[i];
            if (f) f.update(delta);
            // Prefer to read LOD tag from visible LOD child if present
            let lodTag = null;
            if (f && f.lod && Array.isArray(f.lod.children) && f.lod.children.length > 0) {
                const visibleChild = f.lod.children.find(c => c.visible || c.userData._active);
                if (visibleChild && visibleChild.userData && visibleChild.userData.lod) {
                    lodTag = visibleChild.userData.lod;
                }
            }
            // Fallback to convenience mesh userData
            if (lodTag === null && f && f.mesh && f.mesh.userData && f.mesh.userData.lod) {
                lodTag = f.mesh.userData.lod;
            }
            if (lodTag === 'low') lowPolyCount++;
            else if (lodTag === 'full') fullCount++;
        }

        for (let i = 0; i < this.coralPool.length; ++i) {
            const c = this.coralPool[i];
            if (c) c.update(delta);
            
        }
        // perform throttled logging using helper (no logging inside the loop)
        this._logFishLODSummary(lowPolyCount, fullCount);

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


}

export { MyContents };
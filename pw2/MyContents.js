import * as THREE from 'three';
import { MyAxis } from './MyAxis.js';
import { MyRock } from './MyRock.js';
import { MyBubble } from './MyBubble.js';
import { MyCoral } from './MyCoral.js';
import { MyFish } from './MyFish.js';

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

        // multiple corals
        this.coralPool = [];           // array of MyCoral instances
        this.maxCorals = 0;          // pool size
        this.initialCorals = 6;       // spawn at init
        this.spawnCoralInterval = 0.25;     // seconds between spawns (if using incremental spawning)

        // multiple fish
        this.fishPool = [];
        this.maxFish = 100;          // pool size
        this.initialFish = 5;       // spawn at init
        this.spawnFishInterval = 0.25;     // seconds between spawns (if using incremental spawning)

        // bubble holder
        this.bubble = null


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
        this.app.scene.add( this.planeMesh );

        // create and add a rock to the scene
        const rock = new MyRock({ size: 0.5, detail: 0, rockTexture: this.rockTexture });
        rock.position.set(1, 0.2, 1);
        this.app.scene.add(rock);

        // create an initial set of bubbles at random positions
        for (let i = 0; i < this.initialBubbles; ++i) {
            this.spawnRandomBubble();
        }
        /* old bubble
        // create a bubble instance and position it
        this.bubble = new MyBubble({
            radius: 0.05,
            speed: 0.5,
            wobble: 0.1,
            basePos: new THREE.Vector3(0, 0, 0),
        });
        this.app.scene.add(this.bubble);
        */

        /* old coral
        const coral1 = new MyCoral({ height: 2, radius: 0.1, colour: 0xff5500, coralTexture: this.coralTexture, basePos: new THREE.Vector3(0,0,0) });
        this.app.scene.add(coral1);
        */
        for (let i = 0; i < this.maxCorals; ++i) {
            this.spawnRandomCorals();
        }
        /*
        // fish
        const fish1 = new MyFish({ size:0.15, color:0x00ffcc, radius:2, speed:0.8, basePos: new THREE.Vector3(1,1,1) });
        this.app.scene.add(fish1);
        */

        for (let i = 0; i < this.maxFish; ++i) {
            this.spawnRandomFish();
        }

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
            this.app.scene.add(bubble);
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
    
    spawnRandomCorals() {
        // choose random x,z inside floor area (approx -8..8)
        const area = 8;
        const x = (Math.random() * 2 - 1) * area;
        const z = (Math.random() * 2 - 1) * area;
        const y = 0; // on ground

        const basePos = new THREE.Vector3(x, y, z);
        
        if (this.coralPool.length < this.maxCorals) {
            const coral = new MyCoral({
                height: 1 + Math.random() * 3,
                radius: 0.05 + Math.random() * 0.15,
                color: new THREE.Color(Math.random(), Math.random(), Math.random()),
                coralTexture: this.coralTexture,
                basePos: basePos
            });
            this.coralPool.push(coral);
            this.app.scene.add(coral);
        } else {
            // reuse a random coral from pool: reset it
            const i = Math.floor(Math.random() * this.coralPool.length);
            const c = this.coralPool[i];
            c.position.copy(basePos);
            if (!c.parent) this.app.scene.add(c);
        }
        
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
        const bodyLength = Math.max(0.06, size * 0.9);
        const bodyWidth  = Math.max(0.06, size * 0.9);
        const bodyHeight = Math.max(0.06, size * 1.4);
        const tailLength = Math.max(0.12, size * 2.2);
        const tailWidth  = Math.max(0.04, size * 0.45);
        const tailHeight = Math.max(0.06, size * 0.75);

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
        this.app.scene.add(fish);
        this.fishPool.push(fish);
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
        // update bubble animation
        if (this.bubble) {
            this.bubble.update(delta);
        }

        // update fish animation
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
        // Throttle logging to once every _logInterval seconds using wall-clock time so logs still appear when paused
        const now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
        if ((now - this._lastLogTime) / 1000 >= this._logInterval) {
            this._lastLogTime = now;
            const total = lowPolyCount + fullCount;
            // Short throttled summary for normal runs (verbose sample was for debugging and is removed)
            console.log(`Fish LOD summary — total: ${total}, low-poly: ${lowPolyCount}, full: ${fullCount}`);
        }
    }


}

export { MyContents };
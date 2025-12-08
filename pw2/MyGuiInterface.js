import * as THREE from 'three';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
import { MyApp } from './MyApp.js';
import { MyContents } from './MyContents.js';
import { MyFlock } from './MyFlock.js';

/**
    This class customizes the gui interface for the app
*/
class MyGuiInterface  {

    /**
     * 
     * @param {MyApp} app The application object 
     */
    constructor(app) {
        this.app = app
        this.datgui = new GUI();
        this.contents = null
    }

    /**
     * Set the contents object
     * @param {MyContents} contents the contents objects 
     */
    setContents(contents) {
        this.contents = contents
    }

    /**
     * Initialize the gui interface
     */
    init() {
        
        const data = {  
            'diffuse color': this.contents.diffusePlaneColor,
            'specular color': this.contents.specularPlaneColor,
        };

        // General folder
        const generalFolder = this.datgui.addFolder('General'); 
        generalFolder.add(this.contents, 'wireframe').onChange((value) => { 
            this.contents.updateWireframe(value) 
        }).name("Wireframe On/Off");
        generalFolder.add(this.app, 'timePaused').name('Pause Time');
        generalFolder.open();

        // Plane folder
        const planeFolder = this.datgui.addFolder('Plane');
        planeFolder.addColor(data, 'diffuse color').onChange((value) => { 
            this.contents.updateDiffusePlaneColor(value) 
        });
        planeFolder.addColor(data, 'specular color').onChange((value) => { 
            this.contents.updateSpecularPlaneColor(value) 
        });
        planeFolder.add(this.contents, 'planeShininess', 0, 1000)
            .name("shininess")
            .onChange((value) => { 
                this.contents.updatePlaneShininess(value) 
            });
        planeFolder.open();

        // Camera folder
        const cameraFolder = this.datgui.addFolder('Camera');
        const availableCameras = ['Free-Fly', 'Underwater', 'Aquarium', 'Submarine'];
        cameraFolder.add(this.app, 'activeCameraName', availableCameras)
            .name("Active Camera")
            .onChange((value) => {
                // Update active camera
                this.app.activeCamera = this.app.cameras[value];
                // Hide position controls for submarine camera
                const positionController = cameraFolder.controllers.find(c => c.property === 'x');
                if (positionController) {
                    positionController.hidden = (value === 'Submarine');
                }
            });
            
        // Only show position control for non-submarine cameras
        if (this.app.activeCameraName !== 'Submarine') {
            cameraFolder.add(this.app.activeCamera.position, 'x', 0, 10)
                .name("x coord");
        }
        cameraFolder.open();

        // Spot Light folder
        const sunLightFolder = this.datgui.addFolder('Spot Light');
        this.spotGui = {
            color: '#ffffff',
            intensity: this.contents.sunLight.intensity,
            distance: this.contents.sunLight.distance,
            angleDeg: THREE.MathUtils.radToDeg(this.contents.sunLight.angle),
            penumbraPct: this.contents.sunLight.penumbra * 100,
            decay: this.contents.sunLight.decay,
            visible: this.contents.sunLight.visible
        };

        sunLightFolder.addColor(this.spotGui, 'color')
            .name('color')
            .onChange((v) => { 
                this.contents.sunLight.color.set(v); 
            });
        sunLightFolder.add(this.spotGui, 'intensity', 0, 50)
            .name('intensity')
            .onChange((v) => { 
                this.contents.sunLight.intensity = v; 
            });
        sunLightFolder.add(this.spotGui, 'angleDeg', 0, 90)
            .name('angle (deg)')
            .onChange((v) => { 
                this.contents.sunLight.angle = THREE.MathUtils.degToRad(v); 
                this.contents.sunLightHelper.update(); 
            });
        sunLightFolder.add(this.spotGui, 'penumbraPct', 0, 100)
            .name('penumbra (%)')
            .onChange((v) => { 
                this.contents.sunLight.penumbra = v/100; 
                this.contents.sunLightHelper.update(); 
            });
        sunLightFolder.add(this.spotGui, 'visible')
            .name('visible')
            .onChange((v) => { 
                this.contents.sunLight.visible = v; 
                this.contents.sunLightHelper.visible = v; 
            });

        // Spot light position and target controls
        sunLightFolder.add(this.contents.sunLight.position, 'x', -20, 20)
            .name('x coord')
            .onChange(() => { 
                this.contents.sunLightHelper.update(); 
            });
        sunLightFolder.add(this.contents.sunLight.position, 'y', -20, 20)
            .name('y coord')
            .onChange(() => { 
                this.contents.sunLightHelper.update(); 
            });
        sunLightFolder.add(this.contents.sunLight.position, 'z', -20, 20)
            .name('z coord')
            .onChange(() => { 
                this.contents.sunLightHelper.update(); 
            });
        sunLightFolder.add(this.contents.sunLight.target.position, 'x', -20, 20)
            .name('target x')
            .onChange(() => { 
                this.contents.sunLightHelper.update(); 
            });
        sunLightFolder.add(this.contents.sunLight.target.position, 'y', -20, 20)
            .name('target y')
            .onChange(() => { 
                this.contents.sunLightHelper.update(); 
            });
        sunLightFolder.add(this.contents.sunLight.target.position, 'z', -20, 20)
            .name('target z')
            .onChange(() => { 
                this.contents.sunLightHelper.update(); 
            });
        sunLightFolder.open();

        // Flock folder - controls for boids
        const flockFolder = this.datgui.addFolder('Flock');
        const flock = this.contents.flock;
        const flockGui = {
            // 'count' is now number of groups; add fishPerGroup to control group sizes
            groups: flock && flock.groupCount ? flock.groupCount : 6,
            fishPerGroup: flock && flock.groupSize ? flock.groupSize : (flock ? Math.max(1, Math.floor(flock.boids.length / Math.max(1, (flock.groupCount || 1)))) : 25),
            maxSpeed: flock ? flock.maxSpeed : 1.5,
            maxForce: flock ? flock.maxForce : 0.5,
            perception: flock ? flock.perception : 1.2,
            separationDist: flock ? flock.separationDist : 0.5,
            wSeparation: flock ? flock.wSeparation : 2.35,
            wAlignment: flock ? flock.wAlignment : 1.0,
            wCohesion: flock ? flock.wCohesion : 1.0,
            spawnRadius: flock ? flock.spawnRadius : 3.0,
            recreate: () => {
                // remove existing flock group if present
                try {
                    if (this.contents.flock && this.contents.flock.group) {
                        this.contents.fishGroup.remove(this.contents.flock.group);
                    }
                } catch (e) {
                    console.warn('Error removing old flock group', e);
                }
                // create new flock with current params
                const groupCount = Math.max(1, Math.floor(flockGui.groups));
                const groupSize = Math.max(1, Math.floor(flockGui.fishPerGroup));
                const opts = {
                    app: this.app,
                    groupCount: groupCount,
                    groupSize: groupSize,
                    center: new THREE.Vector3(0, 1.2, 0),
                    spawnRadius: flockGui.spawnRadius,
                    maxSpeed: flockGui.maxSpeed,
                    maxForce: flockGui.maxForce,
                    perception: flockGui.perception,
                    separationDist: flockGui.separationDist,
                    wSeparation: flockGui.wSeparation,
                    wAlignment: flockGui.wAlignment,
                    wCohesion: flockGui.wCohesion
                };
                this.contents.flock = new MyFlock(opts);
                this.contents.fishGroup.add(this.contents.flock.group);
                // Always re-register submarine avoidance for new flock
                if (this.contents.submarine) {
                    this.contents.flock.addAvoidTarget(this.contents.submarine, 4.0, 4.0);
                }
            }
        };

        // groups: number of clusters
        flockFolder.add(flockGui, 'groups', 1, 20, 1).name('groups');
        flockFolder.add(flockGui, 'fishPerGroup', 1, 100, 1).name('fish per group');
        flockFolder.add(flockGui, 'spawnRadius', 0.1, 10, 0.1).name('spawn radius');
        flockFolder.add(flockGui, 'maxSpeed', 0.1, 5.0, 0.05).name('max speed').onChange((v) => { if (this.contents.flock) this.contents.flock.maxSpeed = v; });
        flockFolder.add(flockGui, 'maxForce', 0.01, 2.0, 0.01).name('max force').onChange((v) => { if (this.contents.flock) this.contents.flock.maxForce = v; });
        flockFolder.add(flockGui, 'perception', 0.1, 5.0, 0.1).name('perception').onChange((v) => { if (this.contents.flock) this.contents.flock.perception = v; });
        flockFolder.add(flockGui, 'separationDist', 0.01, 2.0, 0.01).name('separation dist').onChange((v) => { if (this.contents.flock) this.contents.flock.separationDist = v; });
        flockFolder.add(flockGui, 'wSeparation', 0.0, 5.0, 0.05).name('weight separation').onChange((v) => { if (this.contents.flock) this.contents.flock.wSeparation = v; });
        flockFolder.add(flockGui, 'wAlignment', 0.0, 5.0, 0.05).name('weight alignment').onChange((v) => { if (this.contents.flock) this.contents.flock.wAlignment = v; });
        flockFolder.add(flockGui, 'wCohesion', 0.0, 5.0, 0.05).name('weight cohesion').onChange((v) => { if (this.contents.flock) this.contents.flock.wCohesion = v; });
        flockFolder.add(flockGui, 'recreate').name('Recreate Flock');
        flockFolder.close();

        const bvHFolder = this.datgui.addFolder('BVH Acceleration');
        bvHFolder.add(this.contents, 'enableBVH').name('Enable BVH Acceleration').onChange((value) => {
            this.contents.enableBVH = value;
            console.log(`BVH Acceleration set to: ${value}`);
            if (value) {
                // build BVHs for scene meshes so acceleration is ready immediately
                try { this.contents.buildAllBVHHelpers(true); } catch (e) {}
                // also ensure flock BVH geometry is initialized
                try { if (this.contents.flock && typeof this.contents.flock._updateBVHGeometry === 'function') this.contents.flock._updateBVHGeometry(); } catch (e) {}
            }
        });

        bvHFolder.add(this.contents, 'enableCollisions').name('Enable Collisions').onChange((v) => {
            this.contents.enableCollisions = v;
            console.log('Collisions:', v);
        });

        bvHFolder.add(this.contents, 'showCollisionSphere').name('Show Collision Sphere').onChange((v) => {
            this.contents.showCollisionSphere = v;
        });

        bvHFolder.add(this.contents, 'showBVHHelper').name('Show All BVH Helpers').onChange((v) => {
            this.contents.toggleAllBVHHelpers(v);
        });

        bvHFolder.close();
    }
}

export { MyGuiInterface };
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
        // General folder
        const generalFolder = this.datgui.addFolder('General'); 
        generalFolder.add(this.contents, 'wireframe').onChange((value) => { 
            this.contents.updateWireframe(value) 
        }).name("Wireframe On/Off");
        generalFolder.add(this.app, 'timePaused').name('Pause Time');
        const ventLODController = generalFolder.add(this.contents, 'ventLODStatus').name('Vent LOD').listen();
        ventLODController.domElement.style.pointerEvents = 'none';
        generalFolder.open();

        const tvFolder = this.datgui.addFolder('TV Control');
        const tvGui = {
            tvColor: '#aaffcc',
            tvIntensity: 0.5,
            tvOn: true,
        };

        tvFolder.add(tvGui, 'tvOn').name('TV Power On/Off').onChange((value) => {
            if (this.contents && this.contents.tv && typeof this.contents.tv.setPower === 'function') {
                this.contents.tv.setPower(value); // true = on, false = off
                this.contents.tv2.setPower(value);
            }
        });
        tvFolder.add(tvGui, 'tvIntensity', 0, 1).name('TV Light Intensity').onChange((value) => {
            if (this.contents && this.contents.tv && typeof this.contents.tv.setLightIntensity === 'function') {
                this.contents.tv.setLightIntensity(value);
                this.contents.tv2.setLightIntensity(value);
            }
        });
        tvFolder.addColor(tvGui, 'tvColor').name('TV Light Color').onChange((value) => {
            if (this.contents && this.contents.tv && typeof this.contents.tv.setLightColor === 'function') {
                this.contents.tv.setLightColor(value);
                this.contents.tv2.setLightColor(value);
            }
        });
        tvFolder.close();

        const seafloorFolder = this.datgui.addFolder('Seafloor');
        const seafloorGui = {
            sandColor: '#997755',
            sandRepeat: 6,
            roughness: 0.8,
            normalScale: 0.5,
            displacementScale: 0.4,
            updateMaterial: () => {
                const ground = this.contents.ground || this.contents.planeMesh;
                if (ground && ground.material) {
                    ground.material.color.setStyle(seafloorGui.sandColor);
                    ground.material.roughness = seafloorGui.roughness;
                    ground.material.displacementScale = seafloorGui.displacementScale;
                    // keep displacement centered so scaling up doesn't lift the floor
                    ground.material.displacementBias = -0.5 * seafloorGui.displacementScale;
                    if (this.contents.sandTexture) {
                        this.contents.sandTexture.repeat.set(seafloorGui.sandRepeat, seafloorGui.sandRepeat);
                    }
                    if (this.contents.sandNormal) {
                        ground.material.normalScale.set(seafloorGui.normalScale, seafloorGui.normalScale);
                    }
                    if (this.contents.sandDisplacement && this.contents.sandDisplacement.repeat) {
                        this.contents.sandDisplacement.repeat.set(seafloorGui.sandRepeat, seafloorGui.sandRepeat);
                    }
                }
            }
        };

        seafloorFolder.addColor(seafloorGui, 'sandColor').name('Sand Color').onChange(seafloorGui.updateMaterial);
        seafloorFolder.add(seafloorGui, 'sandRepeat', 1, 20, 0.5).name('Texture Repeat').onChange(seafloorGui.updateMaterial);
        seafloorFolder.add(seafloorGui, 'roughness', 0.0, 1.0, 0.05).name('Roughness').onChange(seafloorGui.updateMaterial);
        seafloorFolder.add(seafloorGui, 'normalScale', 0.0, 2.0, 0.1).name('Normal Map Scale').onChange(seafloorGui.updateMaterial);
        seafloorFolder.add(seafloorGui, 'displacementScale', 0.0, 1, 0.05).name('Displacement Scale').onChange(seafloorGui.updateMaterial);
        seafloorFolder.close();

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
        
        // Depth of Field controls (only for Free-Fly camera)
        const dofFolder = cameraFolder.addFolder('Depth of Field (Free-Fly only)');
        dofFolder.add(this.app, 'dofEnabled').name('Enable DOF');
        
        dofFolder.add(this.app.bokehParams, 'focus', 0.1, 10.0, 0.1)
            .name('Focus Distance')
            .onChange((value) => {
                if (this.app.bokehPass) {
                    this.app.bokehPass.uniforms['focus'].value = value;
                }
            });

        // Focus range (half-width) around the focus distance where blur is reduced
        dofFolder.add(this.app.bokehParams, 'focusRange', 0.0, 10.0, 0.1)
            .name('Focus Range')
            .onChange((value) => {
                if (this.app.bokehPass) {
                    this.app.bokehPass.uniforms['focusRange'].value = value;
                }
            });
        
        dofFolder.add(this.app.bokehParams, 'aperture', 0, 3, 0.1)
            .name('Aperture')
            .onChange((value) => {
                if (this.app.bokehPass) {
                    this.app.bokehPass.uniforms['aperture'].value = value;
                }
            });
        
        dofFolder.add(this.app.bokehParams, 'maxblur', 0.0, 0.05, 0.001)
            .name('Max Blur')
            .onChange((value) => {
                if (this.app.bokehPass) {
                    this.app.bokehPass.uniforms['maxblur'].value = value;
                }
            });
        
        dofFolder.close();
        
        // Periscope HUD controls (only for Submarine camera)
        const periscopeFolder = cameraFolder.addFolder('Periscope HUD (Submarine only)');
        periscopeFolder.add(this.app, 'periscopeEnabled').name('Enable Periscope HUD');
        
        // Tint controls
        const tintFolder = periscopeFolder.addFolder('Color Tint');
        tintFolder.add(this.app.periscopeParams.tintColor, 'x', 0.0, 2.0, 0.01)
            .name('Red Channel')
            .onChange((value) => {
                if (this.app.periscopePass) {
                    this.app.periscopePass.uniforms['tintColor'].value.x = value;
                }
            });
        tintFolder.add(this.app.periscopeParams.tintColor, 'y', 0.0, 2.0, 0.01)
            .name('Green Channel')
            .onChange((value) => {
                if (this.app.periscopePass) {
                    this.app.periscopePass.uniforms['tintColor'].value.y = value;
                }
            });
        tintFolder.add(this.app.periscopeParams.tintColor, 'z', 0.0, 2.0, 0.01)
            .name('Blue Channel')
            .onChange((value) => {
                if (this.app.periscopePass) {
                    this.app.periscopePass.uniforms['tintColor'].value.z = value;
                }
            });
        tintFolder.add(this.app.periscopeParams, 'tintStrength', 0.0, 1.0, 0.01)
            .name('Tint Strength')
            .onChange((value) => {
                if (this.app.periscopePass) {
                    this.app.periscopePass.uniforms['tintStrength'].value = value;
                }
            });
        tintFolder.close();
        
        // Vignette controls
        periscopeFolder.add(this.app.periscopeParams, 'vignetteSize', 0.1, 1.0, 0.01)
            .name('Vignette Size')
            .onChange((value) => {
                if (this.app.periscopePass) {
                    this.app.periscopePass.uniforms['vignetteSize'].value = value;
                }
            });
        periscopeFolder.add(this.app.periscopeParams, 'vignetteSoftness', 0.0, 0.3, 0.01)
            .name('Vignette Softness')
            .onChange((value) => {
                if (this.app.periscopePass) {
                    this.app.periscopePass.uniforms['vignetteSoftness'].value = value;
                }
            });
        
        // Overlay intensity controls
        periscopeFolder.add(this.app.periscopeParams, 'scratchesIntensity', 0.0, 1.0, 0.01)
            .name('Scratches Intensity')
            .onChange((value) => {
                if (this.app.periscopePass) {
                    this.app.periscopePass.uniforms['scratchesIntensity'].value = value;
                }
            });
        periscopeFolder.add(this.app.periscopeParams, 'crosshairIntensity', 0.0, 1.0, 0.01)
            .name('Scale/Reticle Intensity')
            .onChange((value) => {
                if (this.app.periscopePass) {
                    this.app.periscopePass.uniforms['crosshairIntensity'].value = value;
                }
            });
        periscopeFolder.add(this.app.periscopeParams, 'textIntensity', 0.0, 1.0, 0.01)
            .name('Text Intensity')
            .onChange((value) => {
                if (this.app.periscopePass) {
                    this.app.periscopePass.uniforms['textIntensity'].value = value;
                }
            });
        
        // Periscope DOF controls
        const periscopeDofFolder = periscopeFolder.addFolder('Depth of Field');
        periscopeDofFolder.add(this.app.periscopeParams, 'dofFocus', 0.1, 50.0, 0.1)
            .name('Focus Distance')
            .onChange((value) => {
                if (this.app.periscopeBokehPass) {
                    this.app.periscopeBokehPass.uniforms['focus'].value = value;
                }
            });
        periscopeDofFolder.add(this.app.periscopeParams, 'dofFocusRange', 0.0, 10.0, 0.1)
            .name('Focus Range')
            .onChange((value) => {
                if (this.app.periscopeBokehPass) {
                    this.app.periscopeBokehPass.uniforms['focusRange'].value = value;
                }
            });
        periscopeDofFolder.add(this.app.periscopeParams, 'dofAperture', 0.0, 0.1, 0.001)
            .name('Aperture')
            .onChange((value) => {
                if (this.app.periscopeBokehPass) {
                    this.app.periscopeBokehPass.uniforms['aperture'].value = value;
                }
            });
        periscopeDofFolder.add(this.app.periscopeParams, 'dofMaxBlur', 0.0, 0.01, 0.0001)
            .name('Max Blur')
            .onChange((value) => {
                if (this.app.periscopeBokehPass) {
                    this.app.periscopeBokehPass.uniforms['maxblur'].value = value;
                }
            });
        periscopeDofFolder.close();
        
        periscopeFolder.close();
        cameraFolder.open();

        // Spot Light folder
        const sunLightFolder = this.datgui.addFolder('Spot Light');
        this.spotGui = {
            visible: this.contents.sunLight.visible,
            color: '0x2d4b96',
            intensity: this.contents.sunLight.intensity
        };
        sunLightFolder.add(this.spotGui, 'visible')
            .name('visible')
            .onChange((v) => { 
                this.contents.sunLight.visible = v; 
            });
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
        // Spot light position and target controls
        sunLightFolder.add(this.contents.sunLight.position, 'x', -20, 20) .name('x coord');
        sunLightFolder.add(this.contents.sunLight.position, 'y', -20, 20).name('y coord');
        sunLightFolder.add(this.contents.sunLight.position, 'z', -20, 20).name('z coord');
        sunLightFolder.add(this.contents.sunLight.target.position, 'x', -20, 20).name('target x');
        sunLightFolder.add(this.contents.sunLight.target.position, 'y', -20, 20).name('target y');
        sunLightFolder.add(this.contents.sunLight.target.position, 'z', -20, 20).name('target z');
        sunLightFolder.close();
        

        const frontLightFolder = this.datgui.addFolder('Front Light');
        this.spotGui = {
            visible: this.contents.submarine.headlight.visible,
            color: '0xd2d22d',
            intensity: this.contents.submarine.headlight.intensity,
            decay: this.contents.submarine.headlight.decay
        };
        frontLightFolder.add(this.spotGui, 'visible')
            .name('visible')
            .onChange((v) => { 
                this.contents.submarine.headlight.visible = v; 
                this.contents.submarine.headlightHousing.material.emissiveIntensity = v ? 0.3 : 0;
            });
        frontLightFolder.addColor(this.spotGui, 'color')
            .name('color')
            .onChange((v) => { 
                this.contents.submarine.headlight.color.set(v); 
            });
        frontLightFolder.add(this.spotGui, 'intensity', 0, 500)
            .name('intensity')
            .onChange((v) => { 
                this.contents.submarine.headlight.intensity = v; 
            });
        frontLightFolder.add(this.spotGui, 'decay', 0, 3)
            .name('decay')
            .onChange((v) => { 
                this.contents.submarine.headlight.decay = v; 
            });
        frontLightFolder.close();
        
        const warningLightFolder = this.datgui.addFolder('Warning Light');
        this.spotGui = {
            visible: this.contents.submarine.warningLight.visible,
            color: 'ff0000',
            intensity: this.contents.submarine.warningLight.intensity,
            decay: this.contents.submarine.warningLight.decay,
            frequency: this.contents.submarine.warningLightSpeed
        };
        warningLightFolder.add(this.spotGui, 'visible')
            .name('visible')
            .onChange((v) => { 
                this.contents.submarine.warningLight.visible = v;
                this.contents.submarine.warningLightMaterial.emissiveIntensity = v ? 0.3 : 0;
            });
        warningLightFolder.addColor(this.spotGui, 'color')
            .name('color')
            .onChange((v) => { 
                this.contents.submarine.warningLight.color.set(v); 
                this.contents.submarine.warningLightMaterial.color.set(v);
                this.contents.submarine.warningLightMaterial.emissive.set(v);
            });
        warningLightFolder.add(this.spotGui, 'intensity', 0, 500)
            .name('intensity')
            .onChange((v) => { 
                this.contents.submarine.warningLight.intensity = v; 
            });
        warningLightFolder.add(this.spotGui, 'decay', 0, 3)
            .name('decay')
            .onChange((v) => { 
                this.contents.submarine.warningLight.decay = v; 
            });
        warningLightFolder.add(this.spotGui, 'frequency', 0.1, 10)
            .name('frequency')
            .onChange((v) => { 
                this.contents.submarine.warningLightSpeed = v; 
            });
        
        warningLightFolder.close();
        
        // BVH / Collision debug controls
        const bvhFolder = this.datgui.addFolder('BVH / Collision');
        const bvhGui = {
            enableCollisions: (this.contents) ? !!this.contents.enableCollisions : false,
            showCollider: (this.contents && this.contents.collisionManager && this.contents.collisionManager.levelCollider) ? !!this.contents.collisionManager.levelCollider.visible : false,
            showBVHHelpers: (this.contents && this.contents.collisionManager) ? !!this.contents.collisionManager.showBVHHelper : false,
            visualizeDepth: 7,
            rebuildCollider: () => {
                try {
                    if (this.contents && this.contents.buildAllBVHHelpers) {
                        // force rebuild of helpers (also triggers BVH builds if needed)
                        this.contents.buildAllBVHHelpers(true);
                    }
                } catch (e) { console.warn('Failed to rebuild BVH helpers', e); }
            }
        };

        bvhFolder.add(bvhGui, 'showCollider').name('Show Merged Collider').onChange((v) => {
            try {
                if (this.contents && this.contents.collisionManager && this.contents.collisionManager.levelCollider) {
                    this.contents.collisionManager.levelCollider.visible = v;
                }
            } catch (e) { /* ignore */ }
        });

        bvhFolder.add(bvhGui, 'showBVHHelpers').name('Show BVH Helpers').onChange((v) => {
            try {
                if (this.contents && this.contents.collisionManager) {
                    this.contents.collisionManager.toggleAllBVHHelpers(v);
                }
            } catch (e) { /* ignore */ }
        });

        

        // Enable/disable collisions (moved from BVH Acceleration)
        bvhFolder.add(bvhGui, 'enableCollisions').name('Enable Collisions').onChange((v) => {
            try {
                if (this.contents) {
                    this.contents.enableCollisions = v;
                }
            } catch (e) {}
        });

        const depthController = bvhFolder.add(bvhGui, 'visualizeDepth', 1, 20, 1).name('Helper Depth').onChange((v) => {
            try {
                if (this.contents && this.contents.collisionManager) {
                    for (const entry of this.contents.collisionManager._bvhHelpers.values()) {
                        try {
                            if (entry && entry.helper) {
                                entry.helper.depth = v;
                                if (typeof entry.helper.update === 'function') entry.helper.update();
                            }
                        } catch (ex) {}
                    }
                }
            } catch (e) {}
        });

        bvhFolder.add(bvhGui, 'rebuildCollider').name('Rebuild BVH Colliders');
        bvhFolder.close();
        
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
                // Use the same options as initial page load for consistent spawning
                const opts = {
                    app: this.app,
                    groupCount: flockGui.groups,
                    groupSize: flockGui.fishPerGroup,
                    center: new THREE.Vector3(0, 4.0, 0),
                    spawnRadius: 8.0,
                    sceneBounds: 9.6,
                    scalesTexture: this.contents.scalesTexture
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
            if (value) {
                // build BVHs for scene meshes so acceleration is ready immediately
                try { this.contents.buildAllBVHHelpers(true); } catch (e) {}
                // also ensure flock BVH geometry is initialized
                try { if (this.contents.flock && typeof this.contents.flock._updateBVHGeometry === 'function') this.contents.flock._updateBVHGeometry(); } catch (e) {}
            }
        });


        // removed: Show Collision Sphere control (not needed by default)

        // NOTE: 'Enable Collisions' and 'Show All BVH Helpers' moved to BVH / Collision folder

        bvHFolder.close();

        // Rocks folder
        const rocksFolder = this.datgui.addFolder('Rocks');
        const rocksGui = {
            scale: 1.0,
            count: 50,
            updateScale: () => {
                // Scale all rocks in the scene
                this.contents.rocksGroup.traverse((obj) => {
                    if (obj !== this.contents.rocksGroup && obj.parent === this.contents.rocksGroup) {
                        // Only scale direct children (individual rocks)
                        obj.scale.setScalar(rocksGui.scale);
                    }
                });
            },
            updateCount: () => {
                this.contents.updateRockCount(rocksGui.count);
            }
        };

        rocksFolder.add(rocksGui, 'scale', 0.1, 3.0, 0.1).name('Rock Size').onChange(rocksGui.updateScale);
        rocksFolder.add(rocksGui, 'count', 0, 100, 1).name('Rock Count').onChange(rocksGui.updateCount);
        rocksFolder.close();

        // Corals folder (mirrors Rocks controls)
        const coralsFolder = this.datgui.addFolder('Corals');
        const coralsGui = {
            scale: 1.0,
            count: (this.contents && this.contents.maxCorals) ? this.contents.maxCorals : 50,
            updateScale: () => {
                if (this.contents && typeof this.contents.updateCoralSize === 'function') {
                    this.contents.updateCoralSize(coralsGui.scale);
                } else {
                    // Fallback: scale direct children
                    if (this.contents && this.contents.coralsGroup) {
                        this.contents.coralsGroup.traverse((obj) => {
                            if (obj !== this.contents.coralsGroup && obj.parent === this.contents.coralsGroup) {
                                obj.scale.setScalar(coralsGui.scale);
                            }
                        });
                    }
                }
            },
            updateCount: () => {
                if (this.contents && typeof this.contents.updateCoralCount === 'function') {
                    this.contents.updateCoralCount(coralsGui.count);
                }
            }
        };

        coralsFolder.add(coralsGui, 'scale', 0.1, 4.0, 0.1).name('Coral Size').onChange(coralsGui.updateScale);
        coralsFolder.add(coralsGui, 'count', 0, 200, 1).name('Coral Count').onChange(coralsGui.updateCount);
        coralsFolder.close();

        // Submarine Shield Folder
        const shieldFolder = this.datgui.addFolder('Submarine Shield');
        const shieldParams = {
            c: 1.0,
            p: 1.4
        };
        
        shieldFolder.add(shieldParams, 'c', 0.0, 1.0).name('Intensity (c)').onChange((value) => {
            if (this.contents.submarine) {
                this.contents.submarine.updateShieldParams(value, undefined);
            }
        });
        
        shieldFolder.add(shieldParams, 'p', 0.0, 6.0).name('Falloff (p)').onChange((value) => {
            if (this.contents.submarine) {
                this.contents.submarine.updateShieldParams(undefined, value);
            }
        });
        shieldFolder.close();
    }
}

export { MyGuiInterface };
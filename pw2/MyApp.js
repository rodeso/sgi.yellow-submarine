
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MyContents } from './MyContents.js';
import { MyGuiInterface } from './MyGuiInterface.js';
import Stats from 'three/addons/libs/stats.module.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { PeriscopePass } from './postprocessing/PeriscopePass.js';
import { TextOverlayPass } from './postprocessing/TextOverlayPass.js';
import { PeriscopeTextures } from './PeriscopeTextures.js';
import { TextRenderer } from './TextRenderer.js';

/**
 * This class contains the application object
 */
class MyApp  {
    /**
     * the constructor
     */
    constructor() {
        this.scene = null
        this.stats = null

        // camera related attributes
        this.activeCamera = null
        this.activeCameraName = null
        this.lastCameraName = null
        this.cameras = []
        this.frustumSize = 20
        // alias to the currently active camera (some modules use app.camera)
        this.camera = null

        // other attributes
        this.renderer = null
        this.controls = null
        this.gui = null
        this.axis = null
        this.contents = null
        // global time pause flag (used by contents to freeze time-based updates)
        this.timePaused = false
        
        // Post-processing attributes
        this.composer = null
        this.bokehPass = null
        this.dofEnabled = false
        this.bokehParams = {
            focus: 4.5,
            aperture: 0.025,
            focusRange: 1.5,
            maxblur: 0.002
        }
        
        // Periscope (submarine camera) composer and parameters
        this.periscopeComposer = null
        this.periscopeBokehPass = null
        this.periscopePass = null
        this.textOverlayPass = null
        this.periscopeEnabled = true
        this.periscopeTextRenderer = null
        this.periscopeParams = {
            tintColor: new THREE.Vector3(1.3, 1.7, 0), // greenish-yellow
            tintStrength: 0.7,
            vignetteSize: 0.4,  // Smaller circle for realistic periscope view
            vignetteSoftness: 0.1,  // Sharper edge
            scratchesIntensity: 0.7,
            crosshairIntensity: 0.4,
            textIntensity: 1.0,
            textPosition: [0.05, 0.65],  // x, y position for text overlay
            textScale: [0.4, 0.15],      // width, height for text overlay
            dofFocus: 3.0,
            dofAperture: 0.025,
            dofFocusRange: 1.5,
            dofMaxBlur: 0.003
        }
        this._renderPerf = {
            frame: 0,
            camera: 0,
            contents: 0,
            controls: 0,
            render: 0,
            total: 0
        }
    }

    // Dump textures used in the scene with counts and basic info.
    // Call this from the browser console: appInstance.dumpTextures() or window.dumpTextures()
    dumpTextures() {
        if (!this.scene) { console.warn('No scene found'); return; }
        const texMap = new Map();

        const recordTexture = (tex, owner) => {
            if (!tex) return;
            const id = tex.uuid || (tex.id ? String(tex.id) : null) || tex.src || tex.image || tex;
            if (!id) return;
            let entry = texMap.get(id);
            if (!entry) {
                const img = tex.image || {};
                const w = img.width || (img.canvas && img.canvas.width) || 0;
                const h = img.height || (img.canvas && img.canvas.height) || 0;
                const src = img.src || (img.currentSrc ? img.currentSrc : (img.toDataURL ? '[canvas]' : '[unknown]'));
                entry = { tex, count: 0, w, h, src };
                texMap.set(id, entry);
            }
            entry.count++;
        };

        // traverse scene materials and collect textures
        this.scene.traverse((obj) => {
            if (!obj || !obj.isMesh) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
                if (!mat) continue;
                const props = ['map','alphaMap','aoMap','bumpMap','displacementMap','emissiveMap','envMap','lightMap','metalnessMap','normalMap','roughnessMap'];
                for (const p of props) {
                    try { recordTexture(mat[p], obj); } catch (e) {}
                }
            }
        });

        // Also include textures referenced by other systems (video, canvas) by scanning global references
        // Print results sorted by count desc
        const arr = Array.from(texMap.values()).sort((a,b) => b.count - a.count);
        console.group('[Texture Dump] total distinct:', arr.length);
        for (const e of arr) {
            console.log('count:', e.count, 'size:', e.w + 'x' + e.h, 'src:', e.src || e.tex && e.tex.uuid || '[unknown]');
        }
        console.groupEnd();
        return arr;
    }
    /**
     * initializes the application
     */
    init() {
                
        // Create an empty scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color( 0x101010 );

        this.stats = new Stats()
        this.stats.showPanel(1) // 0: fps, 1: ms, 2: mb, 3+: custom
        document.body.appendChild(this.stats.dom)

        this.initCameras();
        this.setActiveCamera('Free-Fly')

        // Create a renderer with Antialiasing
        this.renderer = new THREE.WebGLRenderer({antialias:true});
        this.renderer.setPixelRatio( window.devicePixelRatio );
        this.renderer.setClearColor("#000000");
        
        // Enable shadow mapping
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        // Configure renderer size
        this.renderer.setSize( window.innerWidth, window.innerHeight );

        // Append Renderer to DOM
        document.getElementById("canvas").appendChild( this.renderer.domElement );

        // Periodically log renderer statistics (draw calls, triangles, memory)
        try {
            if (typeof window !== 'undefined') {
                this._rendererInfoInterval = setInterval(() => {
                    try {
                        if (!this.renderer) return;
                        const info = this.renderer.info || {};
                        const render = info.render || {};
                        const memory = info.memory || {};
                        console.info('[Perf][Renderer]',
                            'calls:', render.calls || 0,
                            'triangles:', render.triangles || 0,
                            'points:', render.points || 0,
                            'lines:', render.lines || 0,
                            'geometries:', memory.geometries || 0,
                            'textures:', memory.textures || 0);
                    } catch (e) {
                        // ignore logging errors
                    }
                }, 1000);
            }
        } catch (e) {}

        // Expose a helper to dump textures for debugging (call window.dumpTextures())
        try {
            if (typeof window !== 'undefined') {
                window.dumpTextures = this.dumpTextures ? this.dumpTextures.bind(this) : () => { console.warn('dumpTextures not available'); };
            }
        } catch (e) {}

        // manage window resizes
        window.addEventListener('resize', this.onResize.bind(this), false );
    }
    
    /**
     * Initialize post-processing composer with depth of field effect
     */
    initPostProcessing() {
        // Create composer for Free-Fly camera
        this.composer = new EffectComposer(this.renderer);
        
        // Add render pass
        const renderPass = new RenderPass(this.scene, this.activeCamera);
        this.composer.addPass(renderPass);
        
        // Add Bokeh (Depth of Field) pass
        this.bokehPass = new BokehPass(this.scene, this.activeCamera, {
            focus: this.bokehParams.focus,
            aperture: this.bokehParams.aperture,
            maxblur: this.bokehParams.maxblur,
            width: window.innerWidth,
            height: window.innerHeight
        });

        if (this.bokehPass.uniforms && this.bokehPass.uniforms['focusRange']) {
            this.bokehPass.uniforms['focusRange'].value = this.bokehParams.focusRange;
        }
        this.composer.addPass(this.bokehPass);
        
        // Add output pass to handle proper tone mapping and color space conversion
        const outputPass = new OutputPass();
        this.composer.addPass(outputPass);
    }
    
    /**
     * Initialize periscope composer for submarine camera
     */
    initPeriscopeComposer() {
        // Generate procedural textures for periscope
        const scratchesTexture = PeriscopeTextures.generateScratchesTexture();
        const crosshairTexture = PeriscopeTextures.generateCrosshairTexture();
        
        // Create text renderer for coordinates display
        // Increase height to fit 4 lines of text (X, Y, Z, Angle)
        this.periscopeTextRenderer = new TextRenderer(512, 256);
        this.periscopeTextRenderer.updateText('X: 0.0\nY: 0.0\nZ: 0.0\nAngle: 0');
        
        // Get submarine camera
        const submarineCamera = this.cameras['Submarine'];
        if (!submarineCamera) {
            console.warn('Submarine camera not found, cannot initialize periscope composer');
            return;
        }
        
        // Create composer for submarine camera
        this.periscopeComposer = new EffectComposer(this.renderer);
        
        // Add render pass
        const renderPass = new RenderPass(this.scene, submarineCamera);
        this.periscopeComposer.addPass(renderPass);
        
        // Add Bokeh (Depth of Field) pass for periscope
        this.periscopeBokehPass = new BokehPass(this.scene, submarineCamera, {
            focus: this.periscopeParams.dofFocus,
            aperture: this.periscopeParams.dofAperture,
            focusRange: this.periscopeParams.dofFocusRange,
            maxblur: this.periscopeParams.dofMaxBlur,
            width: window.innerWidth,
            height: window.innerHeight
        });
        this.periscopeComposer.addPass(this.periscopeBokehPass);
        
        // Add periscope pass (tint, scratches, crosshair, vignette)
        this.periscopePass = new PeriscopePass(
            scratchesTexture, 
            crosshairTexture, 
            {
                tintColor: this.periscopeParams.tintColor,
                tintStrength: this.periscopeParams.tintStrength,
                vignetteSize: this.periscopeParams.vignetteSize,
                vignetteSoftness: this.periscopeParams.vignetteSoftness,
                scratchesIntensity: this.periscopeParams.scratchesIntensity,
                crosshairIntensity: this.periscopeParams.crosshairIntensity
            }
        );
        this.periscopeComposer.addPass(this.periscopePass);
        
        // Add text overlay pass (renders text on top of everything)
        this.textOverlayPass = new TextOverlayPass(
            this.periscopeTextRenderer.getTexture(),
            {
                textIntensity: this.periscopeParams.textIntensity,
                textPosition: this.periscopeParams.textPosition,
                textScale: this.periscopeParams.textScale
            }
        );
        this.periscopeComposer.addPass(this.textOverlayPass);
        
        // Add output pass
        const outputPass = new OutputPass();
        this.periscopeComposer.addPass(outputPass);
    }

    /**
     * initializes all the cameras
     */
    initCameras() {
        const aspect = window.innerWidth / window.innerHeight;

        // Create a basic perspective camera
    // Position Free-Fly camera centered over the scene by default
    const freefly = new THREE.PerspectiveCamera( 75, aspect, 0.1, 1000 )
    // Move X to 0 so camera is centered; start a bit closer to the scene center
    freefly.position.set(0, 6, 8)
        this.cameras['Free-Fly'] = freefly

        const underwater = new THREE.PerspectiveCamera( 75, aspect, 0.1, 1000 )
        underwater.position.set(10,-10,3)
        this.cameras['Underwater'] = underwater

        const aquarium = new THREE.PerspectiveCamera( 75, aspect, 0.1, 1000 )
        aquarium.position.set(0,5,15)
        this.cameras['Aquarium'] = aquarium

        const subCam = new THREE.PerspectiveCamera( 75, aspect, 0.1, 1000 )
        subCam.position.set(0, 2, -6);
        this.cameras['Submarine'] = subCam
    }

    /**
     * sets the active camera by name
     * @param {String} cameraName 
     */
    setActiveCamera(cameraName) {   
        this.activeCameraName = cameraName
        this.activeCamera = this.cameras[this.activeCameraName]
        // keep alias in sync
        this.camera = this.activeCamera
    }

    /**
     * updates the active camera if required
     * this function is called in the render loop
     * when the active camera name changes
     * it updates the active camera and the controls
     */
    updateCameraIfRequired() {

        // camera changed?
        if (this.lastCameraName !== this.activeCameraName) {
            this.lastCameraName = this.activeCameraName;
            this.activeCamera = this.cameras[this.activeCameraName]
            document.getElementById("camera").innerHTML = this.activeCameraName
           
            // call on resize to update the camera aspect ratio
            // among other things
            this.onResize()

            // are the controls yet?
            if (this.controls === null) {
                // Orbit controls allow the camera to orbit around a target.
                this.controls = new OrbitControls( this.activeCamera, this.renderer.domElement );
                this.controls.enableZoom = true;
                // Default orbit target should be slightly above the scene center so Free-Fly orbits around the aquarium
                this.controls.target.set(0, 5, 0);
                this.controls.update();
            }
            else {
                this.controls.object = this.activeCamera
            }
            // keep alias updated whenever active camera changes
            this.camera = this.activeCamera
            
            // Update composer camera for DOF effect
            if (this.composer && this.bokehPass) {
                // Update both render pass and bokeh pass cameras
                this.composer.passes[0].camera = this.activeCamera;
                this.bokehPass.camera = this.activeCamera;
            }
            
            // Update periscope composer camera if switching to/from submarine
            if (this.periscopeComposer && this.activeCameraName === 'Submarine') {
                this.periscopeComposer.passes[0].camera = this.activeCamera;
                if (this.periscopeBokehPass) {
                    this.periscopeBokehPass.camera = this.activeCamera;
                }
            }
            // If we switched to Free-Fly, ensure the orbit target is the aquarium center (slightly above ground)
            if (this.controls && this.activeCameraName === 'Free-Fly') {
                // prefer a slightly lower target to avoid the camera looking straight up
                const targetY = 5;
                const target = new THREE.Vector3(0, targetY, 0);
                this.controls.target.copy(target);
                // Ensure the camera is above the target so it looks downwards rather than up
                if (this.activeCamera.position.y <= targetY + 0.5) {
                    this.activeCamera.position.y = targetY + 2.0;
                }
                this.controls.update();
                // Make sure camera orientation matches the controls target
                try { this.activeCamera.lookAt(target); } catch (e) {}
            }
        }
    }

    /**
     * the window resize handler
     */
    onResize() {
        if (this.activeCamera !== undefined && this.activeCamera !== null) {
            this.activeCamera.aspect = window.innerWidth / window.innerHeight;
            this.activeCamera.updateProjectionMatrix();
            this.renderer.setSize( window.innerWidth, window.innerHeight );
            
            // Update composer size if it exists
            if (this.composer) {
                this.composer.setSize(window.innerWidth, window.innerHeight);
            }
            
            // Update periscope composer size if it exists
            if (this.periscopeComposer) {
                this.periscopeComposer.setSize(window.innerWidth, window.innerHeight);
            }
        }
    }
    /**
     * 
     * @param {MyContents} contents the contents object 
     */
    setContents(contents) {
        this.contents = contents;
    }

    /**
     * @param {MyGuiInterface} contents the gui interface object
     */
    setGui(gui) {   
        this.gui = gui
    }

    /**
    * the main render function. Called in a requestAnimationFrame loop
    */
    render () {
        const now = () => (typeof performance !== 'undefined') ? performance.now() : Date.now();
        const frameStart = now();
        let cameraTime = 0;
        let contentsTime = 0;
        let controlsTime = 0;
        let renderTime = 0;
        this.stats.begin()
        const cameraStart = now();
        this.updateCameraIfRequired()
        cameraTime += now() - cameraStart;

        // update the animation if contents were provided
        if (this.activeCamera !== undefined && this.activeCamera !== null) {
            const contentsStart = now();
            this.contents.update()
            contentsTime += now() - contentsStart;
        }

        // Only update OrbitControls for non-submarine cameras. OrbitControls
        // stores its own target (default 0,0,0) and will override camera
        // orientation when updated. Skip updating it for the Submarine
        // first-person camera which manages orientation manually.
        if (this.controls && this.activeCameraName !== 'Submarine') {
            const controlsStart = now();
            this.controls.update();
            controlsTime += now() - controlsStart;
        }

        // render the scene
        const renderStart = now();
        // Use appropriate composer based on active camera
        if (this.activeCameraName === 'Submarine' && this.periscopeEnabled && this.periscopeComposer) {
            // Update periscope text with submarine coordinates
            if (this.periscopeTextRenderer && this.contents && this.contents.submarine) {
                const submarine = this.contents.submarine;
                const position = submarine.position;
                const rotation = submarine.rotation;
                const text = this.periscopeTextRenderer.formatCoordinates(position, rotation);
                this.periscopeTextRenderer.updateText(text);
            }
            // Use periscope composer for submarine camera (includes DOF, tint, scratches, crosshair, vignette)
            this.periscopeComposer.render();
        } else if (this.dofEnabled && this.activeCameraName === 'Free-Fly' && this.composer) {
            // Use composer for Free-Fly camera with DOF enabled
            this.composer.render();
        } else {
            // Regular rendering for other cameras or when effects are disabled
            this.renderer.render(this.scene, this.activeCamera);
        }
        renderTime += now() - renderStart;

        // subsequent async calls to the render loop
        requestAnimationFrame( this.render.bind(this) );

        this.lastCameraName = this.activeCameraName
        this.stats.end()

        const totalTime = now() - frameStart;
        const perf = this._renderPerf;
        perf.frame++;
        perf.camera += cameraTime;
        perf.contents += contentsTime;
        perf.controls += controlsTime;
        perf.render += renderTime;
        perf.total += totalTime;
        if (perf.frame % 120 === 0) {
            const denom = perf.frame;
            console.info('[Perf][App]',
                'camera:', (perf.camera / denom).toFixed(3), 'ms',
                'contents:', (perf.contents / denom).toFixed(3), 'ms',
                'controls:', (perf.controls / denom).toFixed(3), 'ms',
                'render:', (perf.render / denom).toFixed(3), 'ms',
                'frame:', (perf.total / denom).toFixed(3), 'ms');
            perf.frame = 0;
            perf.camera = 0;
            perf.contents = 0;
            perf.controls = 0;
            perf.render = 0;
            perf.total = 0;
        }
    }
}


export { MyApp };
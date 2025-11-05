import * as THREE from 'three';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
import { MyApp } from './MyApp.js';
import { MyContents } from './MyContents.js';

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
        this.datgui =  new GUI();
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

        const generalFolder = this.datgui.addFolder( 'General' ); 
        generalFolder.add(this.contents, 'wireframe').onChange( (value) => { this.contents.updateWireframe(value) } ).name("Wireframe On/Off");
        // --- Time controls: pause/resume time-based animation ---
        // binds directly to app.timePaused (added in MyApp)
        generalFolder.add(this.app, 'timePaused').name('Pause Time');
        generalFolder.open();
        // adds a folder to the gui interface for the plane
        const planeFolder = this.datgui.addFolder( 'Plane' );
        planeFolder.addColor( data, 'diffuse color' ).onChange( (value) => { this.contents.updateDiffusePlaneColor(value) } );
        planeFolder.addColor( data, 'specular color' ).onChange( (value) => { this.contents.updateSpecularPlaneColor(value) } );
        planeFolder.add(this.contents, 'planeShininess', 0, 1000).name("shininess").onChange( (value) => { this.contents.updatePlaneShininess(value) } );
        planeFolder.open();

        // adds a folder to the gui interface for the camera
        const cameraFolder = this.datgui.addFolder('Camera')
        cameraFolder.add(this.app, 'activeCameraName', [ 'Free-Fly', 'Underwater', 'Aquarium', 'Submarine'] ).name("active camera");
        // note that we are using a property from the app 
        cameraFolder.add(this.app.activeCamera.position, 'x', 0, 10).name("x coord")
        cameraFolder.open()

        const spotLightFolder = this.datgui.addFolder('Spot Light')
        // create a small proxy object to present angle in degrees and penumbra in percent
        this.spotGui = {
            color: '#ffffff',
            intensity: this.contents.spotLight.intensity,
            distance: this.contents.spotLight.distance,
            angleDeg: THREE.MathUtils.radToDeg(this.contents.spotLight.angle),
            penumbraPct: this.contents.spotLight.penumbra * 100,
            decay: this.contents.spotLight.decay,
            visible: this.contents.spotLight.visible
        };

        spotLightFolder.addColor(this.spotGui, 'color').name('color').onChange((v)=>{ this.contents.spotLight.color.set(v); });
        spotLightFolder.add(this.spotGui, 'intensity', 0, 50).name('intensity').onChange((v)=>{ this.contents.spotLight.intensity = v; });
        spotLightFolder.add(this.spotGui, 'distance', 0, 50).name('distance').onChange((v)=>{ this.contents.spotLight.distance = v; });
        spotLightFolder.add(this.spotGui, 'angleDeg', 0, 90).name('angle (deg)').onChange((v)=>{ this.contents.spotLight.angle = THREE.MathUtils.degToRad(v); this.contents.spotLightHelper.update(); });
        spotLightFolder.add(this.spotGui, 'penumbraPct', 0, 100).name('penumbra (%)').onChange((v)=>{ this.contents.spotLight.penumbra = v/100; this.contents.spotLightHelper.update(); });
        spotLightFolder.add(this.spotGui, 'decay', 0, 5).name('decay').onChange((v)=>{ this.contents.spotLight.decay = v; });
        spotLightFolder.add(this.spotGui, 'visible').name('visible').onChange((v)=>{ this.contents.spotLight.visible = v; this.contents.spotLightHelper.visible = v; });

        // position and target controls — call helper.update() after changes so helper redraws
        spotLightFolder.add(this.contents.spotLight.position, 'x', -20, 20).name('x coord').onChange(()=>{ this.contents.spotLightHelper.update(); });
        spotLightFolder.add(this.contents.spotLight.position, 'y', -20, 20).name('y coord').onChange(()=>{ this.contents.spotLightHelper.update(); });
        spotLightFolder.add(this.contents.spotLight.position, 'z', -20, 20).name('z coord').onChange(()=>{ this.contents.spotLightHelper.update(); });
        spotLightFolder.add(this.contents.spotLight.target.position, 'x', -20, 20).name('target x').onChange(()=>{ this.contents.spotLightHelper.update(); });
        spotLightFolder.add(this.contents.spotLight.target.position, 'y', -20, 20).name('target y').onChange(()=>{ this.contents.spotLightHelper.update(); });
        spotLightFolder.add(this.contents.spotLight.target.position, 'z', -20, 20).name('target z').onChange(()=>{ this.contents.spotLightHelper.update(); });
        spotLightFolder.close()
    }

    createCameraFolder() {
        const cameraFolder = this.datgui.addFolder('Camera');
        
        const camera = this.app;
        const cameras = Object.keys(this.app.cameras);
        
        cameraFolder.add(camera, 'activeCameraName', cameras)
            .name("active camera")
            .onChange((value) => this.onCameraChanged(value));
            
        cameraFolder.open();
    }
}

export { MyGuiInterface };
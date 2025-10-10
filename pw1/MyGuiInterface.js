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

        // adds a folder to the gui interface for the plane
        const planeFolder = this.datgui.addFolder( 'Plane' );
        planeFolder.addColor( data, 'diffuse color' ).onChange( (value) => { this.contents.updateDiffusePlaneColor(value) } );
        planeFolder.addColor( data, 'specular color' ).onChange( (value) => { this.contents.updateSpecularPlaneColor(value) } );
        planeFolder.add(this.contents, 'planeShininess', 0, 1000).name("shininess").onChange( (value) => { this.contents.updatePlaneShininess(value) } );
        planeFolder.open();

        // adds a folder to the gui interface for the camera
        const cameraFolder = this.datgui.addFolder('Camera')
        cameraFolder.add(this.app, 'activeCameraName', [ 'Perspective', 'Perspective2', 'Left', 'Right', 'Top', 'Front', 'Back' ] ).name("active camera");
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
        spotLightFolder.open()

        // Lamp Lights folder
        const lampsFolder = this.datgui.addFolder('Lamps')
        
        // Table Lamp controls
        lampsFolder.add(this.contents.tableLampLight, 'visible').name('Table Lamp On/Off').onChange((v)=>{ 
            this.contents.tableLampLightHelper.visible = v; 
        });
        lampsFolder.add(this.contents.tableLampLight, 'intensity', 0, 10, 0.1).name('Table Lamp Intensity').onChange((v)=>{
            // Update the lamp shade emissive intensity based on light intensity
            const lampShade = this.contents.lamp.children[2]; // Shade is the 3rd child (index 2)
            if (lampShade && lampShade.material) {
                // Scale emissive intensity: light intensity 0-10 maps to emissive intensity 0-1
                const emissiveIntensity = v / 10.0;
                lampShade.material.emissiveIntensity = emissiveIntensity;
            }
        });
        
        // Floor Lamp controls
        lampsFolder.add(this.contents.floorLamp.spotlight, 'visible').name('Floor Lamp On/Off').onChange((v)=>{ 
            this.contents.floorLamp.spotlightHelper.visible = v; 
        });
        lampsFolder.add(this.contents.floorLamp.spotlight, 'intensity', 0, 20).name('Floor Lamp Intensity').onChange((v)=>{
            // Update the emissive circle intensity based on spotlight intensity
            if (this.contents.floorLamp.emissiveCircle && this.contents.floorLamp.emissiveCircle.material) {
                // Scale emissive intensity: light intensity 0-20 maps to emissive intensity 0-1
                const emissiveIntensity = v / 20.0;
                this.contents.floorLamp.emissiveCircle.material.emissiveIntensity = emissiveIntensity;
            }
        });

        const tvFolder = this.datgui.addFolder('TV')

        tvFolder.add(this.contents.tvLight, 'visible').name('TV On/Off').onChange((v)=>{ 
            this.contents.tvLightHelper.visible = v;
            this.contents.tv.togglePower(v);
        });
        
        lampsFolder.open()

        const textureFolder = this.datgui.addFolder('Textures')
        textureFolder.add(this.contents, 'activeTextureWrapping', [ 'Clamp to Edge', 'Repeat'] ).name("active texture wrapping").onChange((value) => {
            // Change the wrapping mode of the window texture
            if (value === 'Clamp to Edge') {
                this.contents.windowTexture.wrapS = THREE.ClampToEdgeWrapping;
                this.contents.windowTexture.wrapT = THREE.ClampToEdgeWrapping;
            } else if (value === 'Repeat') {
                this.contents.windowTexture.wrapS = THREE.RepeatWrapping;
                this.contents.windowTexture.wrapT = THREE.RepeatWrapping;
            }
            // Update the texture to reflect the wrapping change
            this.contents.windowTexture.needsUpdate = true;
        });
        
        // Window texture repeat controls
        textureFolder.add(this.contents.windowTexture.repeat, 'x', 0.1, 10).name('repeat X').onChange(()=>{ this.contents.windowTexture.needsUpdate = true; });
        textureFolder.add(this.contents.windowTexture.repeat, 'y', 0.1, 10).name('repeat Y').onChange(()=>{ this.contents.windowTexture.needsUpdate = true; });
        
        // Window texture offset controls
        textureFolder.add(this.contents.windowTexture.offset, 'x', -1, 1).name('offset X').onChange(()=>{ this.contents.windowTexture.needsUpdate = true; });
        textureFolder.add(this.contents.windowTexture.offset, 'y', -1, 1).name('offset Y').onChange(()=>{ this.contents.windowTexture.needsUpdate = true; });
        
        textureFolder.open();

    }
}

export { MyGuiInterface };
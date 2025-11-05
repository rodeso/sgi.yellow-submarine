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
        const spotLightFolder = this.datgui.addFolder('Spot Light');
        this.spotGui = {
            color: '#ffffff',
            intensity: this.contents.spotLight.intensity,
            distance: this.contents.spotLight.distance,
            angleDeg: THREE.MathUtils.radToDeg(this.contents.spotLight.angle),
            penumbraPct: this.contents.spotLight.penumbra * 100,
            decay: this.contents.spotLight.decay,
            visible: this.contents.spotLight.visible
        };

        spotLightFolder.addColor(this.spotGui, 'color')
            .name('color')
            .onChange((v) => { 
                this.contents.spotLight.color.set(v); 
            });
        spotLightFolder.add(this.spotGui, 'intensity', 0, 50)
            .name('intensity')
            .onChange((v) => { 
                this.contents.spotLight.intensity = v; 
            });
        spotLightFolder.add(this.spotGui, 'distance', 0, 50)
            .name('distance')
            .onChange((v) => { 
                this.contents.spotLight.distance = v; 
            });
        spotLightFolder.add(this.spotGui, 'angleDeg', 0, 90)
            .name('angle (deg)')
            .onChange((v) => { 
                this.contents.spotLight.angle = THREE.MathUtils.degToRad(v); 
                this.contents.spotLightHelper.update(); 
            });
        spotLightFolder.add(this.spotGui, 'penumbraPct', 0, 100)
            .name('penumbra (%)')
            .onChange((v) => { 
                this.contents.spotLight.penumbra = v/100; 
                this.contents.spotLightHelper.update(); 
            });
        spotLightFolder.add(this.spotGui, 'decay', 0, 5)
            .name('decay')
            .onChange((v) => { 
                this.contents.spotLight.decay = v; 
            });
        spotLightFolder.add(this.spotGui, 'visible')
            .name('visible')
            .onChange((v) => { 
                this.contents.spotLight.visible = v; 
                this.contents.spotLightHelper.visible = v; 
            });

        // Spot light position and target controls
        spotLightFolder.add(this.contents.spotLight.position, 'x', -20, 20)
            .name('x coord')
            .onChange(() => { 
                this.contents.spotLightHelper.update(); 
            });
        spotLightFolder.add(this.contents.spotLight.position, 'y', -20, 20)
            .name('y coord')
            .onChange(() => { 
                this.contents.spotLightHelper.update(); 
            });
        spotLightFolder.add(this.contents.spotLight.position, 'z', -20, 20)
            .name('z coord')
            .onChange(() => { 
                this.contents.spotLightHelper.update(); 
            });
        spotLightFolder.add(this.contents.spotLight.target.position, 'x', -20, 20)
            .name('target x')
            .onChange(() => { 
                this.contents.spotLightHelper.update(); 
            });
        spotLightFolder.add(this.contents.spotLight.target.position, 'y', -20, 20)
            .name('target y')
            .onChange(() => { 
                this.contents.spotLightHelper.update(); 
            });
        spotLightFolder.add(this.contents.spotLight.target.position, 'z', -20, 20)
            .name('target z')
            .onChange(() => { 
                this.contents.spotLightHelper.update(); 
            });
        spotLightFolder.close();
    }
}

export { MyGuiInterface };
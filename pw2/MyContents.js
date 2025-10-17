import * as THREE from 'three';
import { MyAxis } from './MyAxis.js';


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

        // box related attributes
        this.boxMesh = null
        this.boxMeshSize = 1.0
        this.boxEnabled = false
        this.lastBoxEnabled = null
        this.boxDisplacement = new THREE.Vector3(0,2,0)

        const textureLoader = new THREE.TextureLoader();
        this.floorTexture = textureLoader.load('./textures/floor.png');
        this.floorTextureMirrored = textureLoader.load('./textures/floor.png');
        this.windowTexture = textureLoader.load('./textures/window.jpg');
        this.landscapeTexture = textureLoader.load('./textures/landscape.png');
        this.doorTexture = textureLoader.load('./textures/door.png');
        this.chairTexture = textureLoader.load('./textures/chair.png');
        this.wallBumpMap = textureLoader.load('./textures/interiorwall_bmap.png');
        this.lampTexture = textureLoader.load('./textures/ceramic.jpg');
        // Set wrap mode to repeat in both directions
        this.floorTexture.wrapS = THREE.RepeatWrapping;
        this.floorTexture.wrapT = THREE.RepeatWrapping;
        this.floorTextureMirrored.wrapS = THREE.MirroredRepeatWrapping;
        this.floorTextureMirrored.wrapT = THREE.MirroredRepeatWrapping;
        this.windowTexture.wrapS = THREE.ClampToEdgeWrapping;
        this.windowTexture.wrapT = THREE.ClampToEdgeWrapping;

        this.floorTexture.repeat.set(8, 8);
        this.floorTextureMirrored.repeat.set(8, 8);
        this.windowTexture.repeat.set(1, 1);

        this.wallBumpMap.wrapS = THREE.RepeatWrapping;
        this.wallBumpMap.wrapT = THREE.RepeatWrapping;
        this.wallBumpMap.repeat.set(2, 2);

        this.windowTexture.rotation = Math.PI;
        this.windowTexture.center.set(0.5, 0.5);

        this.activeTextureWrapping = 'Clamp to Edge';

        // plane related attributes
        this.diffusePlaneColor = "#808080"  // Changed to pure red
        this.specularPlaneColor = "#442211"  // Warm brown for wooden floor specular highlights
        this.planeShininess = 100
        this.wallMaterial = new THREE.MeshPhongMaterial({ color: this.diffusePlaneColor, 
            specular: this.specularPlaneColor, emissive: "#000000", shininess: this.planeShininess, map: this.floorTexture })
        
        // window plane material (controlled by GUI texture settings)
        this.windowPlaneMaterial = new THREE.MeshPhongMaterial({ 
            color: "#ffffff", 
            specular: this.specularPlaneColor, 
            emissive: "#000000", 
            shininess: this.planeShininess, 
            map: this.windowTexture,
            side: THREE.DoubleSide 
        })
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
        const ambientLight = new THREE.AmbientLight( 0x444444 );
        this.app.scene.add( ambientLight );


        // add a directional light
        const dirLight = new THREE.DirectionalLight( 0xffffff, 1 );
        dirLight.position.set( 5, 10, 2 );
        dirLight.target.position.set(1,0,1);
        dirLight.intensity = 15;
        //this.app.scene.add( dirLight );

        // add a directional light helper for the previous directional light
        const dirLightHelper = new THREE.DirectionalLightHelper( dirLight, 1 );
        //this.app.scene.add( dirLightHelper );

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
    let plane = new THREE.PlaneGeometry( 10, 10 );
    this.planeMesh = new THREE.Mesh( plane, this.wallMaterial );
    this.planeMesh.rotation.x = -Math.PI / 2;
    this.planeMesh.position.y = -0;
    this.app.scene.add( this.planeMesh );

    
}
    
    /**
     * updates the diffuse plane color and the material
     * @param {THREE.Color} value 
     */
    updateDiffusePlaneColor(value) {
        this.diffusePlaneColor = value
        this.wallMaterial.color.set(this.diffusePlaneColor)
    }
    /**
     * updates the specular plane color and the material
     * @param {THREE.Color} value 
     */
    updateSpecularPlaneColor(value) {
        this.specularPlaneColor = value
        this.wallMaterial.specular.set(this.specularPlaneColor)
    }
    /**
     * updates the plane shininess and the material
     * @param {number} value 
     */
    updatePlaneShininess(value) {
        this.planeShininess = value
        this.wallMaterial.shininess = this.planeShininess
    }
    
    /**
     * builds the box mesh with current parameters
     */
    buildBox() {
        let boxGeometry = new THREE.BoxGeometry(this.boxMeshSize, this.boxMeshSize, this.boxMeshSize);
        let boxMaterial = new THREE.MeshPhongMaterial({ color: 0xffff00 });
        this.boxMesh = new THREE.Mesh(boxGeometry, boxMaterial);
        this.boxMesh.position.copy(this.boxDisplacement);
    }
    
    /**
     * rebuilds the box mesh if required
     * this method is called from the gui interface
     */
    rebuildBox() {
        // remove boxMesh if exists
        if (this.boxMesh !== undefined && this.boxMesh !== null) {  
            this.app.scene.remove(this.boxMesh)
        }
        this.buildBox();
        this.lastBoxEnabled = null
    }
    
    /**
     * updates the box mesh if required
     * this method is called from the render method of the app
     * updates are trigered by boxEnabled property changes
     */
    updateBoxIfRequired() {
        if (this.boxEnabled !== this.lastBoxEnabled) {
            this.lastBoxEnabled = this.boxEnabled
            if (this.boxEnabled) {
                // Build the box if it doesn't exist yet
                if (this.boxMesh === null) {
                    this.buildBox();
                }
                this.app.scene.add(this.boxMesh)
            }
            else {
                this.app.scene.remove(this.boxMesh)
            }
        }
    }

    /**
     * updates the contents
     * this method is called from the render method of the app
     * 
     */
    update() {
        // check if box mesh needs to be updated
        this.updateBoxIfRequired()

        // sets the box mesh position based on the displacement vector (only when built)
        if (this.boxMesh) {
            this.boxMesh.position.x = this.boxDisplacement.x
            this.boxMesh.position.y = this.boxDisplacement.y
            this.boxMesh.position.z = this.boxDisplacement.z
        }


    }


}

export { MyContents };
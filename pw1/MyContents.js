import * as THREE from 'three';
import { MyAxis } from './MyAxis.js';
import { MyTable } from './MyTable.js';
import { MyLamp } from './MyLamp.js';
import { MyChair } from './MyChair.js';
import { MyPictureFrame } from './MyPictureFrame.js';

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
        
        // Set wrap mode to repeat in both directions
        this.floorTexture.wrapS = THREE.RepeatWrapping;
        this.floorTexture.wrapT = THREE.RepeatWrapping;
        this.floorTextureMirrored.wrapS = THREE.MirroredRepeatWrapping;
        this.floorTextureMirrored.wrapT = THREE.MirroredRepeatWrapping;
        this.windowTexture.wrapS = THREE.ClampToEdgeWrapping;
        this.windowTexture.wrapT = THREE.ClampToEdgeWrapping;

        this.floorTexture.repeat.set(4, 4);
        this.floorTextureMirrored.repeat.set(4, 4);
        this.windowTexture.repeat.set(5, 2);

        this.windowTexture.rotation = Math.PI;
        this.windowTexture.center.set(0.5, 0.5);

        this.activeTextureWrapping = 'Clamp to Edge';

        // plane related attributes
        this.diffusePlaneColor = "#808080"  // Changed to pure red
        this.specularPlaneColor = "#000000"
        this.planeShininess = 100
        this.planeMaterial = new THREE.MeshPhongMaterial({ color: this.diffusePlaneColor, 
            specular: this.specularPlaneColor, emissive: "#000000", shininess: this.planeShininess, map: this.floorTexture })
    }

    /**
     * builds the box mesh with material assigned
     */
    buildBox() {    
        let boxMaterial = new THREE.MeshPhongMaterial({ color: "#ffff77", 
        specular: "#000000", emissive: "#000000", shininess: 90 })

        // Create a Cube Mesh with basic material
        let box = new THREE.BoxGeometry(  this.boxMeshSize,  this.boxMeshSize,  this.boxMeshSize );
        this.boxMesh = new THREE.Mesh( box, boxMaterial );
        this.boxMesh.position.y = this.boxDisplacement.y;
        this.boxMesh.rotateX(Math.PI / 6);
        this.boxMesh.rotateX(Math.PI / 6);
        this.boxMesh.scale.set(3,2,1);
    }

    buildCircle() {
        let circleMaterial = new THREE.MeshBasicMaterial( { color: 0xff0000 } );
        let circleGeometry = new THREE.CircleGeometry( 1, 32 );
        this.circleMesh = new THREE.Mesh( circleGeometry, circleMaterial );
        this.circleMesh.rotateX(-Math.PI / 3);
        this.circleMesh.rotateY(Math.PI / 4);
        this.circleMesh.position.set(-5,1,-2);
        this.circleMesh.scale.set(5,4,3);
    }

    buildCilinder() {
        let cilinderMaterial = new THREE.MeshBasicMaterial( { color: 0xff8000 } );
        let cilinderGeometry = new THREE.CylinderGeometry( 1, 1, 2, 32 );
        this.cilinderMesh = new THREE.Mesh( cilinderGeometry, cilinderMaterial );
        this.cilinderMesh.rotateX(Math.PI / 2);
        this.cilinderMesh.position.set(5,1,-2);
        this.cilinderMesh.scale.set(1,2,1);
    }

    buildPolyhedron() {
        let polyhedronMaterial = new THREE.MeshBasicMaterial( { color: 0x00ff00 } );
        let polyhedronGeometry = new THREE.IcosahedronGeometry( 1, 0 );
        this.polyhedronMesh = new THREE.Mesh( polyhedronGeometry, polyhedronMaterial );
        this.polyhedronMesh.position.set(-4, 1, 4);
        this.polyhedronMesh.scale.set(1, 1, 2);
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

        // add a point light on top of the model
        /*
        const pointLight = new THREE.PointLight( 0xffffff, 500, 0 );
        pointLight.position.set( 0, -20, 0 );
        this.app.scene.add( pointLight );
        

        // add a point light helper for the previous point light
        const sphereSize = 0.5;
        const pointLightHelper = new THREE.PointLightHelper( pointLight, sphereSize );
        this.app.scene.add( pointLightHelper );
        */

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
    // ensure target is part of scene so moving it has effect
    this.app.scene.add( this.spotLight.target );
    this.app.scene.add( this.spotLight );

    // helper to visualize spotlight cone
    this.spotLightHelper = new THREE.SpotLightHelper( this.spotLight );
    this.app.scene.add( this.spotLightHelper );
    

    // Create four walls around the floor (simple planes)
    const wallMaterial = new THREE.MeshPhongMaterial({ color: 0xcccccc, side: THREE.DoubleSide });
    const wallMaterialFloor = new THREE.MeshPhongMaterial({ color: 0xcccccc, side: THREE.DoubleSide, map: this.floorTextureMirrored });
    const windowMaterial = new THREE.MeshPhongMaterial({ color: 0xaaaaaa, side: THREE.DoubleSide, map: this.windowTexture });
    const wallHeight = 4;
    const roomSize = 10;

    // back wall (positive z)
    const backWallGeom = new THREE.PlaneGeometry(roomSize, wallHeight);
    const backWall = new THREE.Mesh(backWallGeom, wallMaterialFloor);
    backWall.position.set(0, wallHeight/2 - 0.5, roomSize/2);
    // faces inward
    this.app.scene.add(backWall);

    // front wall (negative z)
    const frontWall = new THREE.Mesh(backWallGeom, wallMaterial);
    frontWall.position.set(0, wallHeight/2 - 0.5, -roomSize/2);
    frontWall.rotation.y = Math.PI;
    this.app.scene.add(frontWall);

    // right wall (positive x)
    const sideWallGeom = new THREE.PlaneGeometry(roomSize, wallHeight);
    const rightWall = new THREE.Mesh(sideWallGeom, wallMaterial);
    rightWall.position.set(roomSize/2, wallHeight/2 - 0.5, 0);
    rightWall.rotation.y = -Math.PI / 2;
    this.app.scene.add(rightWall);

    // left wall (negative x)
    const leftWall = new THREE.Mesh(sideWallGeom, windowMaterial);
    leftWall.position.set(-roomSize/2, wallHeight/2 - 0.5, 0);
    leftWall.rotation.y = Math.PI / 2;
    this.app.scene.add(leftWall);

    // Add picture frames on the walls (implemented in MyPictureFrame)
    const picture1 = new MyPictureFrame({ width: 1.5, height: 1.5, frameWidth: 0.1, color: 0x663300, texturePath: 'https://avatars.githubusercontent.com/u/145766625?v=4' });
    picture1.position.set(0, wallHeight/2, -roomSize/2+0.01); 
    picture1.rotation.y = 0;
    this.app.scene.add(picture1);

    const picture2 = new MyPictureFrame({ width: 1.5, height: 1.5, frameWidth: 0.1, color: 0x663300, texturePath: 'https://avatars.githubusercontent.com/u/146010699?v=4' });
    picture2.position.set(-roomSize/4, wallHeight/2, -roomSize/2+0.01); 
    picture2.rotation.y = 0;
    this.app.scene.add(picture2);

    const picture3 = new MyPictureFrame({ width: 1.5, height: 1.5, frameWidth: 0.1, color: 0x663300, texturePath: 'https://avatars.githubusercontent.com/u/40779553?v=4' });
    picture3.position.set(roomSize/4, wallHeight/2, -roomSize/2+0.01); 
    picture3.rotation.y = 0;
    this.app.scene.add(picture3);

    // Create and add a table (compound object centered on the scene)
    const table = new MyTable({ width: 4, depth: 2.2, legHeight: 1.0, color: 0x8B5A2B });
    table.position.set(0, 0, 0);
    this.app.scene.add(table);

    // Add four chairs around the table
    const chairOpts = { width: 0.8, depth: 0.8, seatHeight: 0.55, seatThickness: 0.08, backrestHeight: 0.7 };
    const chairDistX = 4/2 + 0.6; // table half-width + larger gap for bigger chairs
    const chairDistZ = 2.2/2 + 0.6; // table half-depth + larger gap for bigger chairs

    // Create chairs and rotate them to face the table, clockwise from -x (front)
    const chairs = [];

    const chairFront = new MyChair(chairOpts);
    chairFront.position.set(-chairDistX/1.2, 0, 0);
    chairs.push(chairFront);
    chairFront.rotation.y = Math.PI/2;
    this.app.scene.add(chairFront);

    const chairRightFront = new MyChair(chairOpts);
    chairRightFront.position.set(-chairDistX/3, 0, -chairDistZ/1.2);
    chairs.push(chairRightFront);
    chairRightFront.rotation.y = 0;
    this.app.scene.add(chairRightFront);

    const chairRightBack = new MyChair(chairOpts);
    chairRightBack.position.set(chairDistX/3, 0, -chairDistZ/1.2);
    chairs.push(chairRightBack);
    chairRightBack.rotation.y = 0;
    this.app.scene.add(chairRightBack);

    const chairBack = new MyChair(chairOpts);
    chairBack.position.set(chairDistX/1.2, 0, 0);
    chairs.push(chairBack);
    chairBack.rotation.y = -Math.PI/2;
    this.app.scene.add(chairBack);

    const chairLeftBack = new MyChair(chairOpts);
    chairLeftBack.position.set(chairDistX/3, 0, chairDistZ/1.2);
    chairs.push(chairLeftBack);
    chairLeftBack.rotation.y = Math.PI;
    this.app.scene.add(chairLeftBack);

    const chairLeftFront = new MyChair(chairOpts);
    chairLeftFront.position.set(-chairDistX/3, 0, chairDistZ/1.2);
    chairs.push(chairLeftFront);
    chairLeftFront.rotation.y = Math.PI;
    this.app.scene.add(chairLeftFront);



    // Decorative compound object on the table: a small lamp implemented in MyLamp
    const lamp = new MyLamp({ baseRadius: 0.1, baseHeight: 0.35, stemHeight: 0.2, shadeRadius: 0.2 });
    lamp.position.set(0.5, 1.0 + 0.15/2, 0);
    this.app.scene.add(lamp);


    // Additional decorative object: a bottle (cylinder + cone) on the table
    const bottle = new THREE.Object3D();
    const bottleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 16), new THREE.MeshPhongMaterial({ color: 0x3366ff }));
    bottleBody.position.y = 1.0 + 0.6/2;
    bottle.add(bottleBody);
    const bottleTop = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.15, 12), new THREE.MeshPhongMaterial({ color: 0x223344 }));
    bottleTop.position.y = 1.0 + 0.6 + 0.075;
    bottle.add(bottleTop);
    bottle.position.x = -0.8;
    bottle.position.z = 0.3;
    // bottle constructed but not added to the scene by default

    // box building disabled by default; buildBox() can be triggered from GUI

        // Create a Plane Mesh with basic material
        
        let plane = new THREE.PlaneGeometry( 10, 10 );
        this.planeMesh = new THREE.Mesh( plane, this.planeMaterial );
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
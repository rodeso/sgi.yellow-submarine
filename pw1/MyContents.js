import * as THREE from 'three';
import { MyAxis } from './MyAxis.js';
import { MyTable } from './MyTable.js';
import { MyLamp } from './MyLamp.js';
import { MyChair } from './MyChair.js';
import { MyPictureFrame } from './MyPictureFrame.js';
import { MyFloorLamp } from './MyFloorLamp.js';
import { MyTv } from './MyTv.js';
import { MyWindow } from './MyWindow.js';
import { MyDoor } from './MyDoor.js';
import { MyFlowerPot } from './MyFlowerPot.js';
import { MyHelicopter } from './MyHelicopter.js';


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
    this.app.scene.add( this.spotLightHelper );
    

    // Create four walls around the floor (simple planes)
    // Helper function to create wall material with properly scaled bump map
    const createWallMaterial = (width, height) => {
        const bumpMap = this.wallBumpMap.clone();
        bumpMap.needsUpdate = true;
        bumpMap.wrapS = THREE.RepeatWrapping;
        bumpMap.wrapT = THREE.RepeatWrapping;
        // Scale texture based on actual dimensions to maintain consistent appearance
        // Base scale: 1 repeat per 2 units (assuming wall panels are measured in meters)
        bumpMap.repeat.set(width / 2, height / 2);
        
        return new THREE.MeshPhongMaterial({ 
            color: 0xbdab98, 
            side: THREE.DoubleSide,
            bumpMap: bumpMap,
            bumpScale: 2
        });
    };
    
    const wallMaterialFloor = new THREE.MeshPhongMaterial({ color: 0xcccccc, side: THREE.DoubleSide, map: this.floorTextureMirrored });
    const wallHeight = 4;
    const roomSize = 10;

    // back wall (positive z)
    const backWallGeom = new THREE.PlaneGeometry(roomSize, wallHeight);
    const backWall = new THREE.Mesh(backWallGeom, wallMaterialFloor);
    backWall.position.set(0, wallHeight/2 - 0.5, roomSize/2);
    // faces inward
    this.app.scene.add(backWall);

    // front wall (negative z)
    const frontWallGeom = new THREE.PlaneGeometry(roomSize, wallHeight);
    const frontWall = new THREE.Mesh(frontWallGeom, createWallMaterial(roomSize, wallHeight));
    frontWall.position.set(0, wallHeight/2 - 0.5, -roomSize/2);
    frontWall.rotation.y = Math.PI;
    this.app.scene.add(frontWall);

    // right wall (positive x) - split into panels to create window opening
    // Window dimensions: 2.0 wide × 1.5 high, centered on wall
    const windowWidth = 2.0;
    const windowHeight = 1.5;
    const windowCenterY = wallHeight/2; // Y=2.0 to match the transparent window
    
    // Calculate window edges
    const windowTop = windowCenterY + windowHeight/2; // 2.0 + 0.75 = 2.75
    const windowBottom = windowCenterY - windowHeight/2; // 2.0 - 0.75 = 1.25
    
    // Panel above window (from window top to ceiling)
    const topPanelHeight = (wallHeight - 0.5) - windowTop; // 3.5 - 2.75 = 0.75
    if (topPanelHeight > 0) {
        const topPanelGeom = new THREE.PlaneGeometry(roomSize, topPanelHeight);
        const topPanel = new THREE.Mesh(topPanelGeom, createWallMaterial(roomSize, topPanelHeight));
        const topPanelY = windowTop + topPanelHeight/2; // 2.75 + 0.375 = 3.125
        topPanel.position.set(roomSize/2, topPanelY, 0);
        topPanel.rotation.y = -Math.PI / 2;
        this.app.scene.add(topPanel);
    }
    
    // Panel below window (from floor to window bottom)
    const bottomPanelHeight = windowBottom - (-0.5); // 1.25 - (-0.5) = 1.75
    if (bottomPanelHeight > 0) {
        const bottomPanelGeom = new THREE.PlaneGeometry(roomSize, bottomPanelHeight);
        const bottomPanel = new THREE.Mesh(bottomPanelGeom, createWallMaterial(roomSize, bottomPanelHeight));
        const bottomPanelY = -0.5 + bottomPanelHeight/2; // -0.5 + 0.875 = 0.375
        bottomPanel.position.set(roomSize/2, bottomPanelY, 0);
        bottomPanel.rotation.y = -Math.PI / 2;
        this.app.scene.add(bottomPanel);
    }
    
    // Panel to the left of window (along Z axis, negative side)
    const sidePanelWidth = (roomSize - windowWidth) / 2; // (10 - 2) / 2 = 4
    const leftSidePanelGeom = new THREE.PlaneGeometry(sidePanelWidth, windowHeight);
    const leftSidePanel = new THREE.Mesh(leftSidePanelGeom, createWallMaterial(sidePanelWidth, windowHeight));
    leftSidePanel.position.set(roomSize/2, windowCenterY, -roomSize/2 + sidePanelWidth/2);
    leftSidePanel.rotation.y = -Math.PI / 2;
    this.app.scene.add(leftSidePanel);
    
    // Panel to the right of window (along Z axis, positive side)
    const rightSidePanel = new THREE.Mesh(leftSidePanelGeom, createWallMaterial(sidePanelWidth, windowHeight));
    rightSidePanel.position.set(roomSize/2, windowCenterY, roomSize/2 - sidePanelWidth/2);
    rightSidePanel.rotation.y = -Math.PI / 2;
    this.app.scene.add(rightSidePanel);

    // left wall (negative x) - split into panels to create door opening
    // Door dimensions: 1.0 wide × 2.2 high, positioned near the front wall
    const doorWidth = 1.3;
    const doorHeight = 2.5;
    const doorCenterY = doorHeight / 2; // Door starts from floor: Y = 1.1
    const doorZPosition = -roomSize/2 + 2.5; // 2.5 units from the front wall
    
    // Calculate door edges
    const doorTop = doorCenterY + doorHeight/2; // 1.1 + 1.1 = 2.2
    const doorBottom = doorCenterY - doorHeight/2; // 1.1 - 1.1 = 0
    
    // Panel above door
    const doorTopPanelHeight = (wallHeight - 0.5) - doorTop; // 3.5 - 2.2 = 1.3
    if (doorTopPanelHeight > 0) {
        const doorTopPanelGeom = new THREE.PlaneGeometry(doorWidth + 0.16, doorTopPanelHeight); // Include frame width
        const doorTopPanel = new THREE.Mesh(doorTopPanelGeom, createWallMaterial(doorWidth + 0.16, doorTopPanelHeight));
        const doorTopPanelY = doorTop + doorTopPanelHeight/2;
        doorTopPanel.position.set(-roomSize/2, doorTopPanelY, doorZPosition);
        doorTopPanel.rotation.y = Math.PI / 2;
        this.app.scene.add(doorTopPanel);
    }
    
    // Left wall section (from back wall to door)
    const leftWallSection1Width = roomSize/2 + doorZPosition - (doorWidth + 0.16)/2;
    if (leftWallSection1Width > 0) {
        const leftWallSection1Geom = new THREE.PlaneGeometry(leftWallSection1Width, wallHeight);
        const leftWallSection1 = new THREE.Mesh(leftWallSection1Geom, createWallMaterial(leftWallSection1Width, wallHeight));
        leftWallSection1.position.set(-roomSize/2, wallHeight/2 - 0.5, -roomSize/2 + leftWallSection1Width/2);
        leftWallSection1.rotation.y = Math.PI / 2;
        this.app.scene.add(leftWallSection1);
    }
    
    // Right wall section (from door to back wall, with window cutout)
    const rightWallSectionStart = doorZPosition + (doorWidth + 0.16)/2;
    const rightWallSectionWidth = roomSize/2 - rightWallSectionStart;
    
    // This section needs a window cutout, so split it further
    // Top panel (above window) in this section
    const windowZ = 0; // Window is centered on the wall
    const windowInSectionStart = windowZ - windowWidth/2;
    const windowInSectionEnd = windowZ + windowWidth/2;
    
    // Panel from door to window
    const section2Width = windowInSectionStart - rightWallSectionStart;
    if (section2Width > 0) {
        const section2Geom = new THREE.PlaneGeometry(section2Width, wallHeight);
        const section2 = new THREE.Mesh(section2Geom, createWallMaterial(section2Width, wallHeight));
        section2.position.set(-roomSize/2, wallHeight/2 - 0.5, rightWallSectionStart + section2Width/2);
        section2.rotation.y = Math.PI / 2;
        this.app.scene.add(section2);
    }
    
    // Panels around window (above and below)
    // Top panel above window
    const windowTopPanelHeight = (wallHeight - 0.5) - (wallHeight/2 + windowHeight/2);
    if (windowTopPanelHeight > 0) {
        const windowTopGeom = new THREE.PlaneGeometry(windowWidth, windowTopPanelHeight);
        const windowTopPanel = new THREE.Mesh(windowTopGeom, createWallMaterial(windowWidth, windowTopPanelHeight));
        windowTopPanel.position.set(-roomSize/2, wallHeight/2 + windowHeight/2 + windowTopPanelHeight/2, 0);
        windowTopPanel.rotation.y = Math.PI / 2;
        this.app.scene.add(windowTopPanel);
    }
    
    // Bottom panel below window
    const windowBottomPanelHeight = wallHeight/2 - windowHeight/2 - (-0.5);
    if (windowBottomPanelHeight > 0) {
        const windowBottomGeom = new THREE.PlaneGeometry(windowWidth, windowBottomPanelHeight);
        const windowBottomPanel = new THREE.Mesh(windowBottomGeom, createWallMaterial(windowWidth, windowBottomPanelHeight));
        windowBottomPanel.position.set(-roomSize/2, -0.5 + windowBottomPanelHeight/2, 0);
        windowBottomPanel.rotation.y = Math.PI / 2;
        this.app.scene.add(windowBottomPanel);
    }
    
    // Panel from window to back wall
    const section3Width = roomSize/2 - windowInSectionEnd;
    if (section3Width > 0) {
        const section3Geom = new THREE.PlaneGeometry(section3Width, wallHeight);
        const section3 = new THREE.Mesh(section3Geom, createWallMaterial(section3Width, wallHeight));
        section3.position.set(-roomSize/2, wallHeight/2 - 0.5, windowInSectionEnd + section3Width/2);
        section3.rotation.y = Math.PI / 2;
        this.app.scene.add(section3);
    }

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
    const chairOpts = { 
        width: 0.8, 
        depth: 0.8, 
        seatHeight: 0.55, 
        seatThickness: 0.04, 
        backrestHeight: 0.9,
        seatTexture: this.chairTexture
    };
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



    // small lamp implemented in MyLamp
    this.lamp = new MyLamp({ baseRadius: 0.1, baseHeight: 0.35, stemHeight: 0.2, shadeRadius: 0.2, lampTexture: this.lampTexture });
    this.lamp.position.set(0.5, 1.0 + 0.15/2, 0);
    this.app.scene.add(this.lamp);

    // Add flower pot on the table (opposite side from lamp)
    const flowerPot = new MyFlowerPot({ 
        potRadius: 0.15, 
        potHeight: 0.25,
        potColor: 0xA0522D,
        flowerColor: 0xFF1493,
        stemColor: 0x228B22
    });
    flowerPot.position.set(-0.5, 1.0 + 0.15/2, 0);
    this.app.scene.add(flowerPot);

    // Add a point light to the table lamp 
    this.tableLampLight = new THREE.PointLight(0xffffdd, 5.0, 8); // Much stronger warm white light
    this.tableLampLight.position.set(0.5, 1.0 + 0.15/2 + 0.35 + 0.2 + 0.1, 0); // Inside the lamp shade
    this.tableLampLight.castShadow = true;
    this.tableLampLight.shadow.mapSize.width = 512;
    this.tableLampLight.shadow.mapSize.height = 512;
    this.app.scene.add(this.tableLampLight);

    // Add helper for the table lamp light
    this.tableLampLightHelper = new THREE.PointLightHelper(this.tableLampLight, 0.2);
    this.app.scene.add(this.tableLampLightHelper);

    // Add a tall floor lamp in the corner
    this.floorLamp = new MyFloorLamp({ 
        lowerPoleHeight: 2.0, 
        upperPoleLength: 1.0,
        lightIntensity: 8.0  // Much stronger spotlight
    });
    this.floorLamp.position.set(roomSize/2 - 0.5, 0, -roomSize/2 + 0.5); // Front-right corner
    this.floorLamp.rotation.y = Math.PI * 1.3; // Rotate towards the front (90 degrees)
    this.app.scene.add(this.floorLamp);

    // box building disabled by default; buildBox() can be triggered from GUI

    // Create a Plane Mesh with basic material (floor/background)
    let plane = new THREE.PlaneGeometry( 10, 10 );
    this.planeMesh = new THREE.Mesh( plane, this.wallMaterial );
    this.planeMesh.rotation.x = -Math.PI / 2;
    this.planeMesh.position.y = -0;
    this.app.scene.add( this.planeMesh );
    
    // Create a smaller window plane on the left wall (typical window size)
    let windowPlaneGeom = new THREE.PlaneGeometry( 2, 1.5 );
    this.windowPlaneMesh = new THREE.Mesh( windowPlaneGeom, this.windowPlaneMaterial );
    this.windowPlaneMesh.position.set(-roomSize/2 + 0.01, wallHeight/2, 0);
    this.windowPlaneMesh.rotation.y = Math.PI / 2;
    this.app.scene.add( this.windowPlaneMesh );
    
    // Add transparent window with outside view on the right wall (opposite wall)
    this.transparentWindow = new MyWindow({ 
        width: 2.0, 
        height: 1.5, 
        frameThickness: 0.08,
        frameDepth: 0.15,
        frameColor: 0x8B4513,
        outsideTexture: this.landscapeTexture
    });
    this.transparentWindow.position.set(roomSize/2 - 0.01, wallHeight/2, 0);
    this.transparentWindow.rotation.y = -Math.PI / 2; // Face inward (toward the room)
    this.app.scene.add(this.transparentWindow);
    
    // Add door on the left wall near the front wall
    this.door = new MyDoor({
        width: doorWidth,
        height: doorHeight,
        frameThickness: 0.08,
        frameDepth: 0.15,
        doorThickness: 0.02,
        doorColor: 0x8B4513,
        frameColor: 0x654321,
        doorTexture: this.doorTexture // Use door texture for the door
    });
    this.door.position.set(-roomSize/2 + 0.01, doorCenterY, doorZPosition);
    this.door.rotation.y = Math.PI / 2; // Face inward (toward the room)
    this.app.scene.add(this.door);
    
    // Add TV on the back wall
    this.tv = new MyTv({ 
        width: 2.5, 
        height: 1.4, 
        floorTexture: this.floorTexture,
        videoSrc: './precocerto.mp4'
    });
    this.tv.position.set(0, wallHeight/2, roomSize/2 - 0.45);
    this.app.scene.add(this.tv);
    
    // Add blue spotlight from TV screen to illuminate the room
    this.tvLight = new THREE.SpotLight(0x4da6ff, 8.0, 20, Math.PI / 2.5, 0.3, 0.5); 
    this.tvLight.position.set(0, wallHeight/2, roomSize/2 - 0.65);
    this.tvLight.target.position.set(0, wallHeight/2 - 1, 0); 
    this.app.scene.add(this.tvLight);
    this.app.scene.add(this.tvLight.target);
    
    // Add helper to visualize the light
    this.tvLightHelper = new THREE.SpotLightHelper(this.tvLight);
    this.app.scene.add(this.tvLightHelper);

    // Create and add the helicopter
    this.helicopter = new MyHelicopter(0.2);
    this.helicopter.position.set(-4, 0, -4); // Front-left corner
    this.helicopter.rotation.y = Math.PI / 4; // Angled towards center
    this.app.scene.add(this.helicopter);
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
        
        // Update TV video texture
        if (this.tv && this.tv.update) {
            this.tv.update();
        }
        this.helicopter.update();


    }


}

export { MyContents };
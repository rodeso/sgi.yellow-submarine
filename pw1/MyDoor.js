import * as THREE from 'three';

/**
 * Door implemented as a compound Object3D with frame, door panel, and handle.
 */
class MyDoor extends THREE.Object3D {

    /**
     * @param {object} options width, height, frameThickness, frameDepth, doorColor, frameColor, doorTexture
     */
    constructor(options = {}) {
        super();
        this.type = 'Group';
        const width = options.width || 1.0;
        const height = options.height || 2.2;
        const frameThickness = options.frameThickness || 0.08;
        const frameDepth = options.frameDepth || 0.15;
        const doorThickness = options.doorThickness || 0.05;
        const doorColor = options.doorColor || 0x8B4513; // Brown wood color
        const frameColor = options.frameColor || 0x654321; // Darker brown
        const doorTexture = options.doorTexture || null;

        // Door frame material (wood)
        const frameMaterial = new THREE.MeshPhongMaterial({ 
            color: frameColor,
            shininess: 20 
        });

        // Door panel material
        const doorMaterial = new THREE.MeshPhongMaterial({
            color: doorColor,
            map: doorTexture,
            shininess: 30,
            side: THREE.DoubleSide
        });

        // Door frame borders (top, left, right, bottom threshold)
        // Top frame
        const topFrameGeom = new THREE.BoxGeometry(width + 2*frameThickness, frameThickness, frameDepth);
        const topFrame = new THREE.Mesh(topFrameGeom, frameMaterial);
        topFrame.position.set(0, height/2 + frameThickness/2, 0);
        this.add(topFrame);

        // Left frame
        const sideFrameGeom = new THREE.BoxGeometry(frameThickness, height, frameDepth);
        const leftFrame = new THREE.Mesh(sideFrameGeom, frameMaterial);
        leftFrame.position.set(-width/2 - frameThickness/2, 0, 0);
        this.add(leftFrame);

        // Right frame
        const rightFrame = new THREE.Mesh(sideFrameGeom, frameMaterial);
        rightFrame.position.set(width/2 + frameThickness/2, 0, 0);
        this.add(rightFrame);

        // Bottom threshold
        const thresholdGeom = new THREE.BoxGeometry(width + 2*frameThickness, frameThickness, frameDepth);
        const threshold = new THREE.Mesh(thresholdGeom, frameMaterial);
        threshold.position.set(0, -height/2 - frameThickness/2, 0);
        this.add(threshold);

        // Door panel (main door surface)
        const doorPanelGeom = new THREE.BoxGeometry(width, height, doorThickness);
        const doorPanel = new THREE.Mesh(doorPanelGeom, doorMaterial);
        doorPanel.position.set(0, 0, 0);
        this.add(doorPanel);

        // Door handle (knob)
        const handleMaterial = new THREE.MeshPhongMaterial({
            color: 0xDAA520, // Gold color
            metalness: 0.8,
            shininess: 100
        });

        // Handle cylinder (horizontal)
        const handleGeom = new THREE.CylinderGeometry(0.03, 0.03, 0.15, 16);
        const handle = new THREE.Mesh(handleGeom, handleMaterial);
        handle.rotation.z = Math.PI / 2; // Rotate to horizontal
        handle.position.set(width/2 - 0.15, 0, doorThickness/2 + 0.05);
        this.add(handle);

        // Handle knob (sphere)
        const knobGeom = new THREE.SphereGeometry(0.045, 16, 16);
        const knob = new THREE.Mesh(knobGeom, handleMaterial);
        knob.position.set(width/2 - 0.15, 0, doorThickness/2 + 0.13);
        this.add(knob);

        // Optional: Add door panels (decorative rectangles with texture and elevation)
        const panelMaterial = new THREE.MeshPhongMaterial({
            color: doorColor,
            map: doorTexture, // Add the same texture as the door
            shininess: 50
        });

        const panelThickness = doorThickness + 0.04; // Make panels thicker to be more elevated
        const panelElevation = doorThickness/2 + panelThickness/2; // Offset from door surface

        // Top panel (elevated)
        const topPanelGeom = new THREE.BoxGeometry(width * 0.8, height * 0.35, panelThickness);
        const topPanel = new THREE.Mesh(topPanelGeom, panelMaterial);
        topPanel.position.set(0, height * 0.2, panelElevation);
        this.add(topPanel);

        // Bottom panel (elevated)
        const bottomPanelGeom = new THREE.BoxGeometry(width * 0.8, height * 0.35, panelThickness);
        const bottomPanel = new THREE.Mesh(bottomPanelGeom, panelMaterial);
        bottomPanel.position.set(0, -height * 0.2, panelElevation);
        this.add(bottomPanel);
    }
}

MyDoor.prototype.isGroup = true;

export { MyDoor };

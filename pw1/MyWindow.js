import * as THREE from 'three';

/**
 * Window implemented as a compound Object3D with transparent glass and an outside view.
 * Includes frame and a plane visible through the glass showing an outdoor scene.
 */
class MyWindow extends THREE.Object3D {

    /**
     * @param {object} options width, height, frameThickness, frameColor, outsideTexture
     */
    constructor(options = {}) {
        super();
        this.type = 'Group';
        const width = options.width || 2.0;
        const height = options.height || 1.5;
        const frameThickness = options.frameThickness || 0.08;
        const frameDepth = options.frameDepth || 0.15;
        const frameColor = options.frameColor || 0x8B4513; // Brown wood color
        const outsideTexture = options.outsideTexture || null;

        // Window frame material (wood)
        const frameMaterial = new THREE.MeshPhongMaterial({ 
            color: frameColor,
            shininess: 20 
        });

        // Transparent glass material
        const glassMaterial = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            metalness: 0.0,
            roughness: 0.1,
            transmission: 0.9, // Makes it transparent
            thickness: 0.5,
            transparent: true,
            opacity: 0.3,
            side: THREE.DoubleSide
        });

        // Window frame borders (top, bottom, left, right, center dividers)
        // Top frame
        const topFrameGeom = new THREE.BoxGeometry(width, frameThickness, frameDepth);
        const topFrame = new THREE.Mesh(topFrameGeom, frameMaterial);
        topFrame.position.set(0, height/2 - frameThickness/2, 0);
        this.add(topFrame);

        // Bottom frame
        const bottomFrame = new THREE.Mesh(topFrameGeom, frameMaterial);
        bottomFrame.position.set(0, -height/2 + frameThickness/2, 0);
        this.add(bottomFrame);

        // Left frame
        const sideFrameGeom = new THREE.BoxGeometry(frameThickness, height, frameDepth);
        const leftFrame = new THREE.Mesh(sideFrameGeom, frameMaterial);
        leftFrame.position.set(-width/2 + frameThickness/2, 0, 0);
        this.add(leftFrame);

        // Right frame
        const rightFrame = new THREE.Mesh(sideFrameGeom, frameMaterial);
        rightFrame.position.set(width/2 - frameThickness/2, 0, 0);
        this.add(rightFrame);

        // Center vertical divider
        const centerDividerGeom = new THREE.BoxGeometry(frameThickness, height - 2*frameThickness, frameDepth);
        const centerDivider = new THREE.Mesh(centerDividerGeom, frameMaterial);
        centerDivider.position.set(0, 0, 0);
        this.add(centerDivider);

        // Center horizontal divider
        const horizontalDividerGeom = new THREE.BoxGeometry(width - 2*frameThickness, frameThickness, frameDepth);
        const horizontalDivider = new THREE.Mesh(horizontalDividerGeom, frameMaterial);
        horizontalDivider.position.set(0, 0, 0);
        this.add(horizontalDivider);

        // Glass panes (4 panes due to dividers)
        const paneWidth = (width - 3*frameThickness) / 2;
        const paneHeight = (height - 3*frameThickness) / 2;
        const glassGeom = new THREE.PlaneGeometry(paneWidth, paneHeight);
        
        // Top-left pane
        const glassTL = new THREE.Mesh(glassGeom, glassMaterial);
        glassTL.position.set(-paneWidth/2 - frameThickness/2, paneHeight/2 + frameThickness/2, 0);
        this.add(glassTL);

        // Top-right pane
        const glassTR = new THREE.Mesh(glassGeom, glassMaterial);
        glassTR.position.set(paneWidth/2 + frameThickness/2, paneHeight/2 + frameThickness/2, 0);
        this.add(glassTR);

        // Bottom-left pane
        const glassBL = new THREE.Mesh(glassGeom, glassMaterial);
        glassBL.position.set(-paneWidth/2 - frameThickness/2, -paneHeight/2 - frameThickness/2, 0);
        this.add(glassBL);

        // Bottom-right pane
        const glassBR = new THREE.Mesh(glassGeom, glassMaterial);
        glassBR.position.set(paneWidth/2 + frameThickness/2, -paneHeight/2 - frameThickness/2, 0);
        this.add(glassBR);

        // Outside view plane (visible through the window)
        if (outsideTexture) {
            const outsideMaterial = new THREE.MeshBasicMaterial({
                map: outsideTexture,
                side: THREE.FrontSide
            });
            
            // Make the outside plane larger than the window for a realistic view
            const outsideGeom = new THREE.PlaneGeometry(width * 3, height * 1.5);
            this.outsidePlane = new THREE.Mesh(outsideGeom, outsideMaterial);
            // Position it behind the window (further from the room)
            this.outsidePlane.position.set(0, 0, -0.5);
            this.add(this.outsidePlane);
        }
    }
}

MyWindow.prototype.isGroup = true;

export { MyWindow };

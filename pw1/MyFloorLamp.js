import * as THREE from 'three';

/**
 * MyFloorLamp - A modern floor lamp with angled/bent pole design
 * @constructor
 * @param {object} options - Configuration options for the floor lamp
 * @param {number} options.baseWidth - Width of the base (default: 0.4)
 * @param {number} options.baseDepth - Depth of the base (default: 0.15)
 * @param {number} options.lowerPoleHeight - Height of the lower vertical pole (default: 2.0)
 * @param {number} options.upperPoleLength - Length of the upper angled pole (default: 1.0)
 * @param {number} options.poleColor - Color of the poles (default: 0xc9a961 - brass/gold)
 * @param {number} options.baseColor - Color of the base (default: 0x1a1a1a - black)
 * @param {number} options.shadeColor - Color of the shade (default: 0x1a1a1a - black)
 * @param {boolean} options.enableLight - Whether to add a spotlight (default: true)
 * @param {number} options.lightColor - Color of the spotlight (default: 0xffffff)
 * @param {number} options.lightIntensity - Intensity of the spotlight (default: 3.0)
 * @param {number} options.lightAngle - Angle of the spotlight cone in radians (default: Math.PI / 6)
 * @param {number} options.lightDistance - Distance of the spotlight (default: 10)
 * @param {boolean} options.showHelper - Whether to show the spotlight helper (default: true)
 */
export class MyFloorLamp extends THREE.Object3D {
    constructor(options = {}) {
        super();

        const {
            baseWidth = 0.4,
            baseDepth = 0.15,
            lowerPoleHeight = 2.0,
            upperPoleLength = 1.0,
            poleColor = 0xc9a961,
            baseColor = 0x1a1a1a,
            shadeColor = 0x1a1a1a,
            enableLight = true,
            lightColor = 0xffffff,
            lightIntensity = 3.0,
            lightAngle = Math.PI / 6,
            lightDistance = 10,
            showHelper = true
        } = options;

        const poleRadius = 0.015;
        const baseHeight = 0.03;
        const jointRadius = 0.03;
        const shadeTopRadius = 0.08;
        const shadeBottomRadius = 0.25;
        const shadeHeight = 0.35;

        // Materials
        const baseMaterial = new THREE.MeshPhongMaterial({ 
            color: baseColor, 
            shininess: 50 
        });
        
        const poleMaterial = new THREE.MeshPhongMaterial({ 
            color: poleColor, 
            metalness: 0.8, 
            shininess: 80 
        });
        
        const shadeMaterial = new THREE.MeshPhongMaterial({ 
            color: shadeColor, 
            emissive: 0x111111, 
            shininess: 40 
        });

        // Lamp base (rectangular)
        const baseGeometry = new THREE.BoxGeometry(baseWidth, baseHeight, baseDepth);
        const base = new THREE.Mesh(baseGeometry, baseMaterial);
        base.position.y = baseHeight / 2;
        this.add(base);

        // Lower vertical pole
        const lowerPoleGeometry = new THREE.CylinderGeometry(poleRadius, poleRadius, lowerPoleHeight, 16);
        const lowerPole = new THREE.Mesh(lowerPoleGeometry, poleMaterial);
        lowerPole.position.y = lowerPoleHeight / 2 + baseHeight;
        this.add(lowerPole);

        // Joint/elbow (small sphere at the bend)
        const jointGeometry = new THREE.SphereGeometry(jointRadius, 16, 16);
        const joint = new THREE.Mesh(jointGeometry, poleMaterial);
        joint.position.y = lowerPoleHeight + baseHeight;
        this.add(joint);

        // Upper angled pole
        const upperPoleGeometry = new THREE.CylinderGeometry(poleRadius, poleRadius, upperPoleLength, 16);
        const upperPole = new THREE.Mesh(upperPoleGeometry, poleMaterial);
        // Position at 45 degree angle
        const angleRad = Math.PI / 4;
        const upperPoleX = (upperPoleLength / 2) * Math.sin(angleRad);
        const upperPoleY = lowerPoleHeight + baseHeight + (upperPoleLength / 2) * Math.cos(angleRad);
        upperPole.position.set(upperPoleX, upperPoleY, 0);
        upperPole.rotation.z = -angleRad;
        this.add(upperPole);

        // Shade joint (where shade connects to pole)
        const shadeJointX = upperPoleLength * Math.sin(angleRad);
        const shadeJointY = lowerPoleHeight + baseHeight + upperPoleLength * Math.cos(angleRad);
        const shadeJoint = new THREE.Mesh(jointGeometry, poleMaterial);
        shadeJoint.position.set(shadeJointX, shadeJointY, 0);
        this.add(shadeJoint);

        // Lamp shade (bell/cone shape)
        const shadeGeometry = new THREE.CylinderGeometry(shadeTopRadius, shadeBottomRadius, shadeHeight, 32);
        const shade = new THREE.Mesh(shadeGeometry, shadeMaterial);
        shade.position.set(shadeJointX + 0.15, shadeJointY - shadeHeight / 3.3 - jointRadius, 0);
        shade.rotation.z = 0.8; // Slight angle
        this.add(shade);

        // Add emissive circle at the bottom of the shade cone
        const circleGeometry = new THREE.CircleGeometry(shadeBottomRadius * 0.95, 32); // Slightly smaller than shade bottom
        const circleMaterial = new THREE.MeshPhongMaterial({
            color: lightColor,
            emissive: lightColor,
            emissiveIntensity: 0.4,  // Initial emissive intensity (will be controlled by GUI)
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9
        });
        this.emissiveCircle = new THREE.Mesh(circleGeometry, circleMaterial);
        
        // Match the circle's position and rotation to the shade's base opening
        const tiltAngle = 0.8;
        
        // The shade's center position
        const shadeCenterX = shadeJointX + 0.15;
        const shadeCenterY = shadeJointY - shadeHeight / 3.3 - jointRadius;
        const shadeCenterZ = 0;
        
        // Calculate where the bottom of the cone is after rotation
        // When a cylinder is rotated around Z-axis, the bottom moves
        const bottomDistanceFromCenter = shadeHeight / 2;
        const bottomOffsetX = bottomDistanceFromCenter * Math.sin(tiltAngle);
        const bottomOffsetY = -bottomDistanceFromCenter * Math.cos(tiltAngle);
        
        // Add offset to avoid z-fighting
        const zFightingOffset = 0.01;
        const offsetX = zFightingOffset * Math.sin(tiltAngle);
        const offsetY = -zFightingOffset * Math.cos(tiltAngle);
        
        // Position the circle at the bottom opening of the tilted shade
        this.emissiveCircle.position.set(
            shadeCenterX + bottomOffsetX + offsetX, 
            shadeCenterY + bottomOffsetY + offsetY, 
            shadeCenterZ
        );
        
        // Rotate to align with the bottom opening of the tilted cone
        // The circle needs to be perpendicular to the cone's axis
        // Cone is tilted on Z-axis, so circle rotates on Y-axis to match
        this.emissiveCircle.rotation.y = tiltAngle; // Match the tilt angle
        this.emissiveCircle.rotation.x = Math.PI / 2; // Face downward
        this.add(this.emissiveCircle);

        // Add spotlight inside the shade (optional)
        if (enableLight) {
            // Position the light at the center of the shade opening
            const lightX = shadeJointX + 0.15;
            const lightY = shadeJointY - shadeHeight / 3.3 - jointRadius;
            
            this.spotlight = new THREE.SpotLight(lightColor, lightIntensity, lightDistance, lightAngle, 0.5, 1);
            this.spotlight.position.set(lightX, lightY, 0);
            
            // Point the light downward and slightly forward (adjust based on shade rotation)
            // Create a target for the spotlight
            this.spotlightTarget = new THREE.Object3D();
            this.spotlightTarget.position.set(lightX + 2, 0, 0); // Point down and forward
            this.add(this.spotlightTarget);
            this.spotlight.target = this.spotlightTarget;
            
            // Enable shadows if needed
            this.spotlight.castShadow = true;
            this.spotlight.shadow.mapSize.width = 1024;
            this.spotlight.shadow.mapSize.height = 1024;
            
            this.add(this.spotlight);
            
            // Add spotlight helper to visualize the light cone
            if (showHelper) {
                this.spotlightHelper = new THREE.SpotLightHelper(this.spotlight);
                this.add(this.spotlightHelper);
            }
        }
    }
}

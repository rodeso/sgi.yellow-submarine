import * as THREE from 'three';

/**
 * MySubmarine: A controllable submarine with first-person camera
 */
class MySubmarine extends THREE.Object3D {
    constructor(options = {}) {
        super();
        
        // Movement parameters
        this.forwardSpeed = 0;
        this.maxForwardSpeed = 5;
        this.verticalSpeed = 0;
        this.maxVerticalSpeed = 3;
        this.rotationSpeed = 0.03; // radians per frame when turning
        this.acceleration = 0.1;
        this.deceleration = 0.05;
        
        // Create the main body (horizontal capsule)
        const bodyGeometry = new THREE.CapsuleGeometry(0.5, 2, 16, 8);
        bodyGeometry.rotateZ(Math.PI / 2); // Make it horizontal
        const bodyMaterial = new THREE.MeshPhongMaterial({ 
            color: 0xFFFF00,
            specular: 0x111111,
            shininess: 50
        });
        this.body = new THREE.Mesh(bodyGeometry, bodyMaterial);
        this.add(this.body);

        // Create the hatch (vertical cylinder)
        const hatchGeometry = new THREE.CylinderGeometry(0.2, 0.2, 0.5, 16);
        const hatchMaterial = new THREE.MeshPhongMaterial({ 
            color: 0x444444,
            specular: 0x111111,
            shininess: 50
        });
        this.hatch = new THREE.Mesh(hatchGeometry, hatchMaterial);
        this.hatch.position.set(0, 0.5, 0);
        this.add(this.hatch);

        // Create the periscope (L-shaped tube)
        const periscopeGroup = new THREE.Group();
        const tubeGeometry = new THREE.CylinderGeometry(0.05, 0.05, 0.8, 8);
        const tubeMaterial = new THREE.MeshPhongMaterial({ color: 0x333333 });
        
        // Vertical part
        const verticalTube = new THREE.Mesh(tubeGeometry, tubeMaterial);
        verticalTube.position.set(0, 0.4, 0);
        periscopeGroup.add(verticalTube);
        
        // Horizontal part (rotated)
        const horizontalTube = new THREE.Mesh(tubeGeometry, tubeMaterial);
        horizontalTube.rotation.x = Math.PI / 2;
        horizontalTube.position.set(0, 0.8, 0.4);
        horizontalTube.scale.setY(0.5); // shorter horizontal part
        periscopeGroup.add(horizontalTube);
        
        periscopeGroup.position.set(0, 0.5, 0);
        this.add(periscopeGroup);

        // Create camera mount point slightly above and behind periscope
        this.cameraMount = new THREE.Object3D();
        this.cameraMount.position.set(0, 1.2, -0.5);
        this.add(this.cameraMount);

        // Initialize position
        this.position.set(options.x || 0, options.y || 2, options.z || 0);
    }

    /**
     * Update submarine position and rotation based on current speeds
     * @param {number} delta - Time since last frame in seconds
     */
    update(delta) {
        // Apply forward movement in the direction we're facing
        const forward = new THREE.Vector3(1, 0, 0);
        forward.applyQuaternion(this.quaternion);
        forward.multiplyScalar(this.forwardSpeed * delta);
        this.position.add(forward);

        // Apply vertical movement
        this.position.y += this.verticalSpeed * delta;

        // Natural deceleration
        if (Math.abs(this.forwardSpeed) > 0) {
            this.forwardSpeed *= (1 - this.deceleration);
        }
        if (Math.abs(this.verticalSpeed) > 0) {
            this.verticalSpeed *= (1 - this.deceleration);
        }
    }

    /**
     * Handle keyboard controls
     */
    handleKeyboard(keysPressed) {
        // Forward/Backward (W/S)
        if (keysPressed['w'] || keysPressed['W']) {
            this.forwardSpeed = Math.min(this.maxForwardSpeed, this.forwardSpeed + this.acceleration);
        }
        if (keysPressed['s'] || keysPressed['S']) {
            this.forwardSpeed = Math.max(-this.maxForwardSpeed, this.forwardSpeed - this.acceleration);
        }

        // Turn Left/Right (A/D)
        if (keysPressed['a'] || keysPressed['A']) {
            this.rotation.y += this.rotationSpeed;
        }
        if (keysPressed['d'] || keysPressed['D']) {
            this.rotation.y -= this.rotationSpeed;
        }

        // Up/Down (P/L)
        if (keysPressed['p'] || keysPressed['P']) {
            this.verticalSpeed = Math.min(this.maxVerticalSpeed, this.verticalSpeed + this.acceleration);
        }
        if (keysPressed['l'] || keysPressed['L']) {
            this.verticalSpeed = Math.max(-this.maxVerticalSpeed, this.verticalSpeed - this.acceleration);
        }
    }
}

export { MySubmarine };
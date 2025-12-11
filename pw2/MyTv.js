import * as THREE from 'three';

/**
 * MyTv: A retro diving-helmet style TV inspired by Spongebob's underwater TV
 * Features: half-cylinder base, pill-shaped head with screen, two antennas, internal light
 */
class MyTv extends THREE.Object3D {
    constructor(options = {}) {
        super();

        // Configuration
        this.scale_ = options.scale || 1.0;
        // 4:3 aspect ratio screen (standard retro TV)
        this.screenHeight = options.screenHeight || 0.30;
        this.screenWidth = this.screenHeight * (4/3);  // 4:3 aspect ratio = 0.40

        // Materials
        this.bodyColor = options.bodyColor || 0x8B4513;  // Rusty brown
        this.screenColor = options.screenColor || 0x1a3a2a;  // Dark green-grey
        this.antennaColor = options.antennaColor || 0xB8860B;  // Dark goldenrod
        this.rivetColor = options.rivetColor || 0x444444;

        // Create all parts
        this._createBase();
        this._createHead();
        this._createScreen();
        this._createAntennas();
        this._createSideHandles();
        this._createRivets();
        this._createKnobs();
        this._createInternalLight();

        // Apply overall scale
        this.scale.setScalar(this.scale_);
    }

    // Full cylinder base (pedestal)
    _createBase() {
        // Create a full cylinder for the base
        const baseRadius = 0.32;
        const baseHeight = 0.22;
        const baseGeometry = new THREE.CylinderGeometry(baseRadius, baseRadius * 1.15, baseHeight, 32);
        
        const baseMaterial = new THREE.MeshStandardMaterial({
            color: this.bodyColor,
            roughness: 0.7,
            metalness: 0.3
        });

        this.base = new THREE.Mesh(baseGeometry, baseMaterial);
        this.base.position.set(0, baseHeight / 2, 0);
        this.add(this.base);

        // Top cap of base (where head sits) - neck connector
        const capGeometry = new THREE.CylinderGeometry(0.18, 0.22, 0.06, 32);
        const capMesh = new THREE.Mesh(capGeometry, baseMaterial);
        capMesh.position.set(0, baseHeight + 0.03, 0);
        this.add(capMesh);
    }

    // Half-oval helmet - cut flat on the front where the screen sits
    _createHead() {
        const headMaterial = new THREE.MeshStandardMaterial({
            color: this.bodyColor,
            roughness: 0.65,
            metalness: 0.35
        });

        // Half-sphere: phiStart=0, phiLength=PI creates a hemisphere
        // We orient it so the flat cut faces forward (+Z direction)
        const radius = 0.32;
        const halfSphereGeometry = new THREE.SphereGeometry(
            radius,      // radius
            32,          // widthSegments
            24,          // heightSegments
            0,           // phiStart
            Math.PI * 2, // phiLength (full rotation around Y)
            0,           // thetaStart
            Math.PI / 2  // thetaLength (half sphere)
        );
        
        // Rotate so the flat face points forward (+Z)
        halfSphereGeometry.rotateX(-Math.PI / 2);
        
        this.head = new THREE.Mesh(halfSphereGeometry, headMaterial);
        this.head.position.set(0, 0.55, 0);
        this.head.scale.set(1.1, 0.95, 1.0);  // Slightly wider
        this.add(this.head);

        // Flat front face (cap) - circle that covers the flat side
        const capGeometry = new THREE.CircleGeometry(radius, 32);
        const capMaterial = new THREE.MeshStandardMaterial({
            color: this.bodyColor,
            roughness: 0.65,
            metalness: 0.35
        });
        const frontCap = new THREE.Mesh(capGeometry, capMaterial);
        frontCap.position.set(0, 0.55, 0);
        frontCap.scale.set(1.1, 0.95, 1.0);  // Match head scale
        this.add(frontCap);

        // Screen bezel/frame - simple rectangular frame on the flat front
        const frameThickness = 0.03;
        const frameDepth = 0.04;
        const frameWidth = this.screenWidth + 0.04;
        const frameHeight = this.screenHeight + 0.04;

        const frameMaterial = new THREE.MeshStandardMaterial({
            color: 0x8B7355,  // Brass color
            roughness: 0.4,
            metalness: 0.5
        });

        // Top bar
        const topBar = new THREE.Mesh(
            new THREE.BoxGeometry(frameWidth, frameThickness, frameDepth),
            frameMaterial
        );
        topBar.position.set(0, 0.55 + this.screenHeight/2 + frameThickness/2, 0.02);
        this.add(topBar);

        // Bottom bar
        const bottomBar = new THREE.Mesh(
            new THREE.BoxGeometry(frameWidth, frameThickness, frameDepth),
            frameMaterial
        );
        bottomBar.position.set(0, 0.55 - this.screenHeight/2 - frameThickness/2, 0.02);
        this.add(bottomBar);

        // Left bar
        const leftBar = new THREE.Mesh(
            new THREE.BoxGeometry(frameThickness, this.screenHeight, frameDepth),
            frameMaterial
        );
        leftBar.position.set(-this.screenWidth/2 - frameThickness/2, 0.55, 0.02);
        this.add(leftBar);

        // Right bar
        const rightBar = new THREE.Mesh(
            new THREE.BoxGeometry(frameThickness, this.screenHeight, frameDepth),
            frameMaterial
        );
        rightBar.position.set(this.screenWidth/2 + frameThickness/2, 0.55, 0.02);
        this.add(rightBar);
    }

    // The screen where video plays - sits on the flat front of the half-oval
    _createScreen() {
        const screenGeometry = new THREE.PlaneGeometry(this.screenWidth, this.screenHeight, 1, 1);

        // Screen material - will receive video texture
        this.screenMaterial = new THREE.MeshStandardMaterial({
            color: this.screenColor,
            roughness: 0.3,
            metalness: 0.1,
            emissive: 0x0a1a0a,
            emissiveIntensity: 0.3,
            side: THREE.DoubleSide
        });

        this.screen = new THREE.Mesh(screenGeometry, this.screenMaterial);
        this.screen.position.set(0, 0.55, 0.025);  // On the flat front face
        this.add(this.screen);
    }

    // Two V-shaped antennas on top
    _createAntennas() {
        const antennaMaterial = new THREE.MeshStandardMaterial({
            color: this.antennaColor,
            roughness: 0.4,
            metalness: 0.6
        });

        // Antenna base (small cylinder on top of head)
        const antennaBaseGeometry = new THREE.CylinderGeometry(0.04, 0.05, 0.06, 16);
        this.antennaBase = new THREE.Mesh(antennaBaseGeometry, antennaMaterial);
        this.antennaBase.position.set(0, 0.85, 0);
        this.add(this.antennaBase);

        // Left antenna (angled outward)
        const antennaGeometry = new THREE.CylinderGeometry(0.015, 0.02, 0.4, 8);
        
        this.leftAntenna = new THREE.Mesh(antennaGeometry, antennaMaterial);
        this.leftAntenna.position.set(-0.12, 1.05, 0);
        this.leftAntenna.rotation.z = Math.PI / 6;  // Tilt left
        this.add(this.leftAntenna);

        // Left antenna tip (small sphere)
        const tipGeometry = new THREE.SphereGeometry(0.025, 8, 8);
        const leftTip = new THREE.Mesh(tipGeometry, antennaMaterial);
        leftTip.position.set(-0.22, 1.22, 0);
        this.add(leftTip);

        this.rightAntenna = new THREE.Mesh(antennaGeometry, antennaMaterial);
        this.rightAntenna.position.set(0.12, 1.05, 0);
        this.rightAntenna.rotation.z = -Math.PI / 6;  // Tilt right
        this.add(this.rightAntenna);

        // Right antenna tip
        const rightTip = new THREE.Mesh(tipGeometry, antennaMaterial);
        rightTip.position.set(0.22, 1.22, 0);
        this.add(rightTip);
    }

    // Side handles (like diving helmet ear covers)
    _createSideHandles() {
        const handleMaterial = new THREE.MeshStandardMaterial({
            color: this.bodyColor,
            roughness: 0.6,
            metalness: 0.35
        });

        const handleGeometry = new THREE.CylinderGeometry(0.08, 0.08, 0.12, 16);

        // Left handle
        this.leftHandle = new THREE.Mesh(handleGeometry, handleMaterial);
        this.leftHandle.position.set(-0.38, 0.55, 0);
        this.leftHandle.rotation.z = Math.PI / 2;
        this.add(this.leftHandle);

        // Right handle
        this.rightHandle = new THREE.Mesh(handleGeometry, handleMaterial);
        this.rightHandle.position.set(0.38, 0.55, 0);
        this.rightHandle.rotation.z = Math.PI / 2;
        this.add(this.rightHandle);

        // Vent slits on left handle
        const slitGeometry = new THREE.BoxGeometry(0.02, 0.008, 0.06);
        const slitMaterial = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });
        for (let i = 0; i < 4; i++) {
            const slit = new THREE.Mesh(slitGeometry, slitMaterial);
            slit.position.set(-0.44, 0.52 + i * 0.025, 0);
            this.add(slit);
        }
    }

    // Decorative rivets around the helmet
    _createRivets() {
        const rivetGeometry = new THREE.SphereGeometry(0.018, 8, 8);
        const rivetMaterial = new THREE.MeshStandardMaterial({
            color: this.rivetColor,
            roughness: 0.5,
            metalness: 0.6
        });

        // Rivets around the screen bezel
        const rivetPositions = [
            // Top row (around screen)
            [-0.21, 0.70, 0.04], [-0.06, 0.72, 0.04], [0.06, 0.72, 0.04], [0.22, 0.70, 0.04],
            // Bottom row (around screen)
            [-0.21, 0.40, 0.04], [-0.06, 0.38, 0.04], [0.06, 0.38, 0.04], [0.22, 0.40, 0.04],
            // Side columns
            [-0.22, 0.55, 0.04], [-0.22, 0.62, 0.04], [-0.22, 0.48, 0.04],
            [0.22, 0.55, 0.04], [0.22, 0.62, 0.04], [0.22, 0.48, 0.04],
            // Base rivets
            [-0.2, 0.15, 0.04], [-0.08, 0.15, 0.04], [0.08, 0.15, 0.04], [0.2, 0.15, 0.04]
        ];

        rivetPositions.forEach(pos => {
            const rivet = new THREE.Mesh(rivetGeometry, rivetMaterial);
            rivet.position.set(pos[0], pos[1], pos[2]);
            this.add(rivet);
        });
    }

    // Knobs and buttons on the base
    _createKnobs() {
        const knobMaterial = new THREE.MeshStandardMaterial({
            color: 0x2a2a2a,
            roughness: 0.4,
            metalness: 0.5
        });

        // Left dial/knob
        const dialGeometry = new THREE.CylinderGeometry(0.04, 0.045, 0.03, 16);
        this.leftDial = new THREE.Mesh(dialGeometry, knobMaterial);
        this.leftDial.position.set(-0.12, 0.12, 0.28);
        this.leftDial.rotation.x = Math.PI / 2;
        this.add(this.leftDial);

        // Right dial/knob
        this.rightDial = new THREE.Mesh(dialGeometry, knobMaterial);
        this.rightDial.position.set(0.12, 0.12, 0.28);
        this.rightDial.rotation.x = Math.PI / 2;
        this.add(this.rightDial);

        // Center button
        const buttonGeometry = new THREE.SphereGeometry(0.025, 16, 16);
        this.centerButton = new THREE.Mesh(buttonGeometry, knobMaterial);
        this.centerButton.position.set(0, 0.1, 0.3);
        this.add(this.centerButton);
    }

    // Internal point light to simulate screen glow
    _createInternalLight() {
        this.internalLight = new THREE.PointLight(0x88ffaa, 0.8, 1.5, 2);
        this.internalLight.position.set(0, 0.55, 0.1);
        this.add(this.internalLight);

        // Optional: add a subtle spotlight pointing forward from screen
        this.screenGlow = new THREE.SpotLight(0xaaffcc, 0.5, 2, Math.PI / 4, 0.5, 1);
        this.screenGlow.position.set(0, 0.55, 0.25);
        this.screenGlow.target.position.set(0, 0.55, 1);
        this.add(this.screenGlow);
        this.add(this.screenGlow.target);
    }

    /**
     * Apply a video texture to the screen
     * @param {THREE.Texture} texture - The video texture to display
     */
    setVideoTexture(texture) {
        if (!texture || !this.screenMaterial) return;
        this.screenMaterial.map = texture;
        this.screenMaterial.emissive.set(0x222222);
        this.screenMaterial.emissiveIntensity = 0.5;
        this.screenMaterial.needsUpdate = true;
    }

    /**
     * Set the internal light color (matches video mood)
     * @param {number|THREE.Color} color 
     */
    setLightColor(color) {
        if (this.internalLight) this.internalLight.color.set(color);
        if (this.screenGlow) this.screenGlow.color.set(color);
    }

    /**
     * Set light intensity
     * @param {number} intensity 
     */
    setLightIntensity(intensity) {
        if (this.internalLight) this.internalLight.intensity = intensity;
        if (this.screenGlow) this.screenGlow.intensity = intensity * 0.6;
    }

    /**
     * Turn TV on/off (toggles light and screen emissive)
     * @param {boolean} on 
     */
    setPower(on) {
        if (this.internalLight) this.internalLight.visible = on;
        if (this.screenGlow) this.screenGlow.visible = on;
        if (this.screenMaterial) {
            this.screenMaterial.emissiveIntensity = on ? 0.5 : 0;
            this.screenMaterial.needsUpdate = true;
        }
    }

    /**
     * Get the screen mesh for direct texture manipulation
     * @returns {THREE.Mesh}
     */
    getScreenMesh() {
        return this.screen;
    }

    /**
     * Animate antennas (subtle wobble)
     * @param {number} delta - Time delta
     */
    update(delta) {
        const t = performance.now() * 0.001;
        // Subtle antenna wobble
        if (this.leftAntenna) {
            this.leftAntenna.rotation.z = Math.PI / 6 + Math.sin(t * 2) * 0.02;
        }
        if (this.rightAntenna) {
            this.rightAntenna.rotation.z = -Math.PI / 6 + Math.sin(t * 2 + 1) * 0.02;
        }
    }
}

export { MyTv };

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

        // Temporary array to hold meshes before merging
        this.meshesToMerge = [];

        // Create all parts
        this._createBase();
        this._createHead();
        // Screen is kept separate for texture updates
        this._createScreen();
        this._createAntennas();
        this._createSideHandles();
        this._createRivets();
        this._createKnobs();
        
        // Merge all static parts into one mesh
        this._mergeMeshes();

        this._createInternalLight();

        // Apply overall scale
        this.scale.setScalar(this.scale_);
    }

    _mergeMeshes() {
        if (this.meshesToMerge.length === 0) return;

        const geometries = [];
        let vertexCount = 0;
        let indexCount = 0;

        // Prepare geometries
        for (const mesh of this.meshesToMerge) {
            mesh.updateMatrix();
            const geom = mesh.geometry.clone();
            geom.applyMatrix4(mesh.matrix);

            // Bake color into vertex colors
            const color = mesh.material.color;
            const count = geom.attributes.position.count;
            const colors = new Float32Array(count * 3);
            for (let i = 0; i < count; i++) {
                colors[i * 3] = color.r;
                colors[i * 3 + 1] = color.g;
                colors[i * 3 + 2] = color.b;
            }
            geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

            // Ensure UVs exist
            if (!geom.attributes.uv) {
                const uvs = new Float32Array(count * 2);
                geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
            }

            geometries.push(geom);
            vertexCount += count;
            if (geom.index) indexCount += geom.index.count;
            else indexCount += count;
        }

        // Merge buffers
        const positionArray = new Float32Array(vertexCount * 3);
        const normalArray = new Float32Array(vertexCount * 3);
        const colorArray = new Float32Array(vertexCount * 3);
        const uvArray = new Float32Array(vertexCount * 2);
        const indexArray = new (vertexCount > 65535 ? Uint32Array : Uint16Array)(indexCount);

        let vOffset = 0;
        let iOffset = 0;

        for (const g of geometries) {
            const pos = g.attributes.position;
            const norm = g.attributes.normal;
            const col = g.attributes.color;
            const uv = g.attributes.uv;
            const idx = g.index;

            positionArray.set(pos.array, vOffset * 3);
            if (norm) normalArray.set(norm.array, vOffset * 3);
            if (col) colorArray.set(col.array, vOffset * 3);
            if (uv) uvArray.set(uv.array, vOffset * 2);

            if (idx) {
                for (let i = 0; i < idx.count; i++) {
                    indexArray[iOffset + i] = idx.array[i] + vOffset;
                }
                iOffset += idx.count;
            } else {
                for (let i = 0; i < pos.count; i++) {
                    indexArray[iOffset + i] = i + vOffset;
                }
                iOffset += pos.count;
            }

            vOffset += pos.count;
        }

        const mergedGeometry = new THREE.BufferGeometry();
        mergedGeometry.setAttribute('position', new THREE.BufferAttribute(positionArray, 3));
        mergedGeometry.setAttribute('normal', new THREE.BufferAttribute(normalArray, 3));
        mergedGeometry.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));
        mergedGeometry.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));
        mergedGeometry.setIndex(new THREE.BufferAttribute(indexArray, 1));

        const mergedMaterial = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.6,
            metalness: 0.4
        });

        this.bodyMesh = new THREE.Mesh(mergedGeometry, mergedMaterial);
        this.bodyMesh.castShadow = true;
        this.bodyMesh.receiveShadow = true;
        this.add(this.bodyMesh);

        // Clear temporary array
        this.meshesToMerge = [];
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

        const base = new THREE.Mesh(baseGeometry, baseMaterial);
        base.position.set(0, baseHeight / 2, 0);
        this.meshesToMerge.push(base);

        // Top cap of base (where head sits) - neck connector
        const capGeometry = new THREE.CylinderGeometry(0.18, 0.22, 0.06, 32);
        const capMesh = new THREE.Mesh(capGeometry, baseMaterial);
        capMesh.position.set(0, baseHeight + 0.03, 0);
        this.meshesToMerge.push(capMesh);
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
        
        const head = new THREE.Mesh(halfSphereGeometry, headMaterial);
        head.position.set(0, 0.55, 0);
        head.scale.set(1.1, 0.95, 1.0);  // Slightly wider
        this.meshesToMerge.push(head);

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
        this.meshesToMerge.push(frontCap);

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
        this.meshesToMerge.push(topBar);

        // Bottom bar
        const bottomBar = new THREE.Mesh(
            new THREE.BoxGeometry(frameWidth, frameThickness, frameDepth),
            frameMaterial
        );
        bottomBar.position.set(0, 0.55 - this.screenHeight/2 - frameThickness/2, 0.02);
        this.meshesToMerge.push(bottomBar);

        // Left bar
        const leftBar = new THREE.Mesh(
            new THREE.BoxGeometry(frameThickness, this.screenHeight, frameDepth),
            frameMaterial
        );
        leftBar.position.set(-this.screenWidth/2 - frameThickness/2, 0.55, 0.02);
        this.meshesToMerge.push(leftBar);

        // Right bar
        const rightBar = new THREE.Mesh(
            new THREE.BoxGeometry(frameThickness, this.screenHeight, frameDepth),
            frameMaterial
        );
        rightBar.position.set(this.screenWidth/2 + frameThickness/2, 0.55, 0.02);
        this.meshesToMerge.push(rightBar);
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
        const antennaBase = new THREE.Mesh(antennaBaseGeometry, antennaMaterial);
        antennaBase.position.set(0, 0.85, 0);
        this.meshesToMerge.push(antennaBase);

        // Left antenna (angled outward)
        const antennaGeometry = new THREE.CylinderGeometry(0.015, 0.02, 0.4, 8);
        
        const leftAntenna = new THREE.Mesh(antennaGeometry, antennaMaterial);
        leftAntenna.position.set(-0.12, 1.05, 0);
        leftAntenna.rotation.z = Math.PI / 6;  // Tilt left
        this.meshesToMerge.push(leftAntenna);

        // Left antenna tip (small sphere)
        const tipGeometry = new THREE.SphereGeometry(0.025, 8, 8);
        const leftTip = new THREE.Mesh(tipGeometry, antennaMaterial);
        leftTip.position.set(-0.22, 1.22, 0);
        this.meshesToMerge.push(leftTip);

        const rightAntenna = new THREE.Mesh(antennaGeometry, antennaMaterial);
        rightAntenna.position.set(0.12, 1.05, 0);
        rightAntenna.rotation.z = -Math.PI / 6;  // Tilt right
        this.meshesToMerge.push(rightAntenna);

        // Right antenna tip
        const rightTip = new THREE.Mesh(tipGeometry, antennaMaterial);
        rightTip.position.set(0.22, 1.22, 0);
        this.meshesToMerge.push(rightTip);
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
        const leftHandle = new THREE.Mesh(handleGeometry, handleMaterial);
        leftHandle.position.set(-0.38, 0.55, 0);
        leftHandle.rotation.z = Math.PI / 2;
        this.meshesToMerge.push(leftHandle);

        // Right handle
        const rightHandle = new THREE.Mesh(handleGeometry, handleMaterial);
        rightHandle.position.set(0.38, 0.55, 0);
        rightHandle.rotation.z = Math.PI / 2;
        this.meshesToMerge.push(rightHandle);

        // Vent slits on left handle
        const slitGeometry = new THREE.BoxGeometry(0.02, 0.008, 0.06);
        const slitMaterial = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });
        for (let i = 0; i < 4; i++) {
            const slit = new THREE.Mesh(slitGeometry, slitMaterial);
            slit.position.set(-0.44, 0.52 + i * 0.025, 0);
            this.meshesToMerge.push(slit);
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
            this.meshesToMerge.push(rivet);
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
        const leftDial = new THREE.Mesh(dialGeometry, knobMaterial);
        leftDial.position.set(-0.12, 0.12, 0.28);
        leftDial.rotation.x = Math.PI / 2;
        this.meshesToMerge.push(leftDial);

        // Right dial/knob
        const rightDial = new THREE.Mesh(dialGeometry, knobMaterial);
        rightDial.position.set(0.12, 0.12, 0.28);
        rightDial.rotation.x = Math.PI / 2;
        this.meshesToMerge.push(rightDial);

        // Center button
        const buttonGeometry = new THREE.SphereGeometry(0.025, 16, 16);
        const centerButton = new THREE.Mesh(buttonGeometry, knobMaterial);
        centerButton.position.set(0, 0.1, 0.3);
        this.meshesToMerge.push(centerButton);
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
        // Animation disabled because antennas are now merged into the static body mesh
    }
}

export { MyTv };

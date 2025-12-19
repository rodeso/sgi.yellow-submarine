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
        this.yawSpeed = 0; // Current yaw (turning) speed
        this.maxYawSpeed = 0.03; // Maximum yaw speed (radians per frame)
        this.acceleration = 0.1;
        this.deceleration = 0.05;

        //body parameters
        this.bodyLength = 2;
        this.bodyRadius = 0.5;

        // Create the main body (horizontal capsule)
        const bodyGeometry = new THREE.CapsuleGeometry(this.bodyRadius, this.bodyLength, 16, 32);
        bodyGeometry.rotateZ(Math.PI / 2); // Make it horizontal
        
        // Create a low-poly collision proxy (much faster for BVH queries)
        this.collisionGeometry = new THREE.CapsuleGeometry(this.bodyRadius, this.bodyLength, 4, 4);
        this.collisionGeometry.rotateZ(Math.PI / 2);
        
        const bodyMaterial = new THREE.MeshPhongMaterial({ 
            color: 0xFFFF00,
            specular: 0x111111,
            shininess: 50
        });
        this.body = new THREE.Mesh(bodyGeometry, bodyMaterial);
        this.add(this.body);

        // Create the hatch (vertical cylinder)
        const hatchGeometry = new THREE.CylinderGeometry(0.2, 0.2, 0.5, 32);
        const hatchMaterial = new THREE.MeshPhongMaterial({ 
            color: 0xFF0000,
            specular: 0x111111,
            shininess: 50
        });
        this.hatch = new THREE.Mesh(hatchGeometry, hatchMaterial);
        this.hatch.position.set(0, 0.5, 0);
        this.add(this.hatch);

        // Create the periscope (L-shaped tube)
        const periscopeGroup = new THREE.Group();
        const tubeGeometry = new THREE.CylinderGeometry(0.05, 0.05, 0.8, 16);
        const tubeMaterial = new THREE.MeshPhongMaterial({ color: 0x333333 });
        
        // Vertical part
        const verticalTube = new THREE.Mesh(tubeGeometry, tubeMaterial);
        verticalTube.position.set(0, this.bodyRadius - 0.15, 0);
        periscopeGroup.add(verticalTube);
        
        // Horizontal part
        const horizontalTube = new THREE.Mesh(tubeGeometry, tubeMaterial);
        horizontalTube.rotation.x = Math.PI / 2;
        horizontalTube.scale.setY(0.5); // shorter horizontal part
        horizontalTube.rotation.z = Math.PI / 2;
        horizontalTube.position.set(0.2, this.bodyRadius + 0.2, 0);
        periscopeGroup.add(horizontalTube);

        // periscope glass
        const periscopeGlassGeometry = new THREE.SphereGeometry(0.04, 16);
        const periscopeGlassMaterial = new THREE.MeshPhongMaterial({ 
            color: 0x0000FF,
            transparent: true,
            opacity: 0.75,
            side: THREE.DoubleSide
        });

        const periscopeGlass = new THREE.Mesh(periscopeGlassGeometry, periscopeGlassMaterial);
        periscopeGlass.rotation.y = Math.PI / 2;
        periscopeGlass.position.set(0.4, this.bodyRadius + 0.2, 0);
        periscopeGroup.add(periscopeGlass);
        
        // Create warning light on top of periscope
        const warningLightGeometry = new THREE.SphereGeometry(0.03, 16, 16);
        this.warningLightMaterial = new THREE.MeshStandardMaterial({ 
            color: 0xff0000,
            emissive: 0xff0000,
            emissiveIntensity: 1.0,
            metalness: 0.2,
            roughness: 0.3
        });
        this.warningLight = new THREE.Mesh(warningLightGeometry, this.warningLightMaterial);
        this.warningLight.position.set(0, this.bodyRadius + 0.23, 0);
        periscopeGroup.add(this.warningLight);
        
        // Add a point light for the warning light glow effect
        this.warningLight = new THREE.PointLight(0xff0000, 2, 3);
        this.warningLight.position.set(0, this.bodyRadius + 0.23, 0);
        periscopeGroup.add(this.warningLight);
        
        // Pulsation parameters for warning light
        this.warningLightTime = 0;
        this.warningLightSpeed = 1.0; // cycles per second
        
        periscopeGroup.position.set(0, this.bodyRadius, 0);
        // Store periscope group for rotation and position control
        this.periscopeGroup = periscopeGroup;
        // Periscope rotation parameters
        this.periscopeRotationY = 0; // left/right rotation
        this.periscopeRotationSpeed = 0.025; // radians per frame
        this.maxPeriscopeRotation = Number.MAX_VALUE; // allow full rotation
        // Periscope vertical position offset
        this.periscopeYOffset = 0;
        this.maxPeriscopeYOffset = 0.3;
        this.periscopeYSpeed = 0.01; // units per frame
        this.add(periscopeGroup);

        // Create the window
        const windowGeometry = new THREE.SphereGeometry(0.25, 16);
        const windowMaterial = new THREE.MeshPhongMaterial({ 
            color: 0x0000FF,
            transparent: true,
            opacity: 0.75,
            side: THREE.DoubleSide
        });

        this.window = new THREE.Mesh(windowGeometry, windowMaterial);
        this.window.position.set(this.bodyLength - 0.6, 0, 0);
        this.add(this.window);

        // Create submarine spotlight (headlight)
        this.headlight = new THREE.SpotLight(0xd2d22d, 100);
        this.headlight.angle = Math.PI / 6; // 30 degree cone
        this.headlight.penumbra = 0.7;
        this.headlight.decay = 2;
        this.headlight.distance = 15;
        this.headlight.castShadow = true;
        
        // Configure shadow properties
        this.headlight.shadow.mapSize.width = 1024;
        this.headlight.shadow.mapSize.height = 1024;
        this.headlight.shadow.camera.near = 0.5;
        this.headlight.shadow.camera.far = 20;
        this.headlight.shadow.camera.fov = 45;
        
        // Position at the front/top of submarine
        this.headlight.position.set(this.bodyLength - 0.75, -0.35, 0);
        
        // Target position (forward and downward)
        this.headlight.target.position.set(this.bodyLength + 5, -2, 0);
        
        // Add both light and target to submarine
        this.add(this.headlight);
        this.add(this.headlight.target);

        // Optional: Create a small mesh to represent the headlight housing
        const headlightHousingGeometry = new THREE.CylinderGeometry(0.08, 0.1, 0.15, 16);
        const headlightHousingMaterial = new THREE.MeshPhongMaterial({ 
            color: 0x333333,
            emissive: 0xffffaa,
            emissiveIntensity: 0.3
        });
        this.headlightHousing = new THREE.Mesh(headlightHousingGeometry, headlightHousingMaterial);
        this.headlightHousing.rotation.z = (Math.PI * 2) / 6;
        this.headlightHousing.position.set(this.bodyLength-0.65, -0.35, 0);
        this.add(this.headlightHousing);

        // Side windows
        const sideWindowGeometry = new THREE.SphereGeometry(0.15, 16, 16);
        const sideWindowMaterial = new THREE.MeshPhongMaterial({ 
            color: 0x0000FF,
            transparent: true,
            opacity: 0.75,
            side: THREE.DoubleSide
        });
        
        const leftWindow1 = new THREE.Mesh(sideWindowGeometry, sideWindowMaterial);
        leftWindow1.position.set(this.bodyLength/4, 0, this.bodyRadius-0.1);
        this.add(leftWindow1);

        const leftWindow2 = new THREE.Mesh(sideWindowGeometry, sideWindowMaterial);
        leftWindow2.position.set(0, 0, this.bodyRadius - 0.1);
        this.add(leftWindow2);

        const leftWindow3 = new THREE.Mesh(sideWindowGeometry, sideWindowMaterial);
        leftWindow3.position.set(-this.bodyLength/4, 0, this.bodyRadius-0.1);
        this.add(leftWindow3);

        const rightWindow1 = new THREE.Mesh(sideWindowGeometry, sideWindowMaterial);
        rightWindow1.position.set(this.bodyLength/4, 0, -this.bodyRadius+0.1);
        this.add(rightWindow1);

        const rightWindow2 = new THREE.Mesh(sideWindowGeometry, sideWindowMaterial);
        rightWindow2.position.set(0, 0, -this.bodyRadius+0.1);
        this.add(rightWindow2);

        const rightWindow3 = new THREE.Mesh(sideWindowGeometry, sideWindowMaterial);
        rightWindow3.position.set(-this.bodyLength/4, 0, -this.bodyRadius+0.1);
        this.add(rightWindow3);

        // keep a handle to all windows for easy texture assignment
        this.windows = [
            this.window,
            leftWindow1, leftWindow2, leftWindow3,
            rightWindow1, rightWindow2, rightWindow3
        ];

        // internal video screens placed behind windows
        this.videoScreens = [];
        this._createVideoScreens();

        // Add fins
        const finVertices = new Float32Array([
            0.0, -0.6, -0.8,   // bottom point
            0.0, 0.0, -0.3,    // front
            0.0, 0.0, -1.3     // back
        ]);
                
        const finMaterial = new THREE.MeshPhongMaterial({ 
            color: 0xFF0000,
            specular: 0x111111,
            shininess: 50,
            side: THREE.DoubleSide  // make fin visible from both sides
        });

    const finGeometry = new THREE.BufferGeometry();
    finGeometry.setAttribute('position', new THREE.BufferAttribute(finVertices, 3));
    finGeometry.computeVertexNormals();
    // expose fins as instance properties so they can be animated
    this.finV = new THREE.Mesh(finGeometry, finMaterial);
    this.add(this.finV);

    this.finV.rotation.x = Math.PI/2;
    this.finV.position.set(-1.7, -0.75, 0);
    this.finV.rotation.z = Math.PI/2;

    this.finH = new THREE.Mesh(finGeometry, finMaterial);
    this.finH.rotation.z = Math.PI/2;
    this.finH.position.set(-1.25, 0, 1.4);
    this.finH.scale.set(2, 2, 1.75);

    this.add(this.finH);


        // Create camera mount point at the tip of the periscope glass
        this.cameraMount = new THREE.Object3D();
        this.cameraMount.position.set(0.4, 0, 0); // positioned at periscope glass tip
        this.periscopeGroup.add(this.cameraMount); // attach to periscope group so it rotates with it

        // Initialize position
        this.position.set(options.x || 0, options.y || 2, options.z || 0);
        // Shield state
        this._shieldEnabled = false;
        this._shieldTime = 0;
        this._createShieldProxy();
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

        // Apply yaw rotation (turning)
        this.rotation.y += this.yawSpeed;

        // Natural deceleration
        if (Math.abs(this.forwardSpeed) > 0) {
            this.forwardSpeed *= (1 - this.deceleration);
        }
        if (Math.abs(this.verticalSpeed) > 0) {
            this.verticalSpeed *= (1 - this.deceleration);
        }
        if (Math.abs(this.yawSpeed) > 0) {
            this.yawSpeed *= (1 - this.deceleration);
        }

        // Animate warning light pulsation only if visible
        if (this.warningLight && this.warningLight.visible) {
            this.warningLightTime += delta;
            const pulse = (Math.sin(this.warningLightTime * this.warningLightSpeed * Math.PI * 2) + 1) / 2;
            const minIntensity = 0.2;
            const maxIntensity = 1.0;
            const intensity = minIntensity + pulse * (maxIntensity - minIntensity);
            if (this.warningLightMaterial) {
                this.warningLightMaterial.emissiveIntensity = intensity;
            }
            this.warningLight.intensity = intensity * 3;
        } else {
            if (this.warningLightMaterial) {
                this.warningLightMaterial.emissiveIntensity = 0;
            }
            if (this.warningLight) {
                this.warningLight.intensity = 0;
            }
        }

        // Animate fins: rotate opposite to yaw changes to simulate control surface response
        if (this.finV && this.finH) {
            const yawDelta = this.rotation.y - (this.prevRotationY !== undefined ? this.prevRotationY : this.rotation.y);
            const factor = -5.0; // negative so fins move opposite to yaw
            const maxAngle = 0.6; // clamp angle (~34 degrees)
            let finAngle = yawDelta * factor;
            finAngle = Math.max(-maxAngle, Math.min(maxAngle, finAngle));
            // target rotations
            const targetV = Math.PI / 2 + finAngle; // vertical fin target
            const targetH = Math.PI / 2 - finAngle; // horizontal fin target
            // smooth toward target using lerp based on delta (use small factor for smoothness)
            const t = (typeof delta === 'number' && delta > 0) ? Math.min(1, 6 * delta) : 0.2;
            this.finV.rotation.x = THREE.MathUtils.lerp(this.finV.rotation.x, targetV, t);
            this.finH.rotation.z = THREE.MathUtils.lerp(this.finH.rotation.z, targetH, t);
            this.prevRotationY = this.rotation.y;
        }

        // Update shield glow visibility
        if (this.shieldParts) {
            for (const mesh of this.shieldParts) {
                mesh.visible = !!this._shieldEnabled;
            }
        }
    }

    // Update shield parameters (c = intensity coefficient, p = power/falloff)
    updateShieldParams(c, p) {
        if (this.shieldParts) {
            for (const mesh of this.shieldParts) {
                if (mesh.material && mesh.material.uniforms) {
                    if (c !== undefined) mesh.material.uniforms.c.value = c;
                    if (p !== undefined) mesh.material.uniforms.p.value = p;
                }
            }
        }
    }

    // Create a detailed shield that follows the submarine parts
    _createShieldProxy() {
        this.shieldParts = [];
        const margin = 0.25;

        const uniforms = {
            c: { value: 1.0 },
            p: { value: 1.4 },
            glowColor: { value: new THREE.Color(0xffff00) }
        };

        const vert = `
            uniform float c;
            uniform float p;
            varying float intensity;
            void main() 
            {
                vec3 vNormal = normalize( normalMatrix * normal );
                vec3 vViewPosition = - ( modelViewMatrix * vec4( position, 1.0 ) ).xyz;
                vec3 vView = normalize( vViewPosition );
                intensity = pow( c - dot(vNormal, vView), p );
                
                gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
            }
        `;

        const frag = `
            uniform vec3 glowColor;
            varying float intensity;
            void main() 
            {
                vec3 glow = glowColor * intensity;
                gl_FragColor = vec4( glow, 1.0 );
            }
        `;

        const baseMaterial = new THREE.ShaderMaterial({
            uniforms: uniforms,
            vertexShader: vert,
            fragmentShader: frag,
            side: THREE.FrontSide,
            blending: THREE.AdditiveBlending,
            transparent: true,
            depthWrite: false
        });

        const createPart = (geo, parent, pos, rot, scl) => {
            const mat = baseMaterial.clone();
            mat.uniforms = THREE.UniformsUtils.clone(uniforms);
            
            const mesh = new THREE.Mesh(geo, mat);
            mesh.renderOrder = 999;
            mesh.visible = !!this._shieldEnabled;
            mesh.castShadow = false;
            mesh.receiveShadow = false;
            mesh.raycast = () => {}; 

            if (pos) mesh.position.copy(pos);
            if (rot) mesh.rotation.copy(rot);
            if (scl) mesh.scale.copy(scl);

            parent.add(mesh);
            this.shieldParts.push(mesh);
            return mesh;
        };

        // 1. Body
        const bodyGeo = new THREE.CapsuleGeometry(this.bodyRadius + margin, this.bodyLength + margin, 16, 32);
        bodyGeo.rotateZ(Math.PI / 2);
        createPart(bodyGeo, this);

        // 2. Hatch
        const hatchGeo = new THREE.CylinderGeometry(0.2 + margin, 0.2 + margin, 0.5 + margin, 32);
        createPart(hatchGeo, this, this.hatch.position);

        // 3. Periscope
        const pVertGeo = new THREE.CylinderGeometry(0.05 + margin, 0.05 + margin, 0.8 + margin, 16);
        createPart(pVertGeo, this.periscopeGroup, new THREE.Vector3(0, this.bodyRadius - 0.15, 0));
        
        const pHorizGeo = new THREE.CylinderGeometry(0.05 + margin, 0.05 + margin, 0.8 + margin, 16);
        const pHoriz = createPart(pHorizGeo, this.periscopeGroup, new THREE.Vector3(0.2, this.bodyRadius + 0.2, 0));
        pHoriz.rotation.set(Math.PI/2, 0, Math.PI/2);
    }

    // Public API to enable/disable shield
    showShield(enabled) {
        this._shieldEnabled = !!enabled;
        if (this.shieldParts) {
            this.shieldParts.forEach(p => p.visible = !!this._shieldEnabled);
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
            this.yawSpeed = Math.min(this.maxYawSpeed, this.yawSpeed + this.acceleration * 0.01);
        }
        if (keysPressed['d'] || keysPressed['D']) {
            this.yawSpeed = Math.max(-this.maxYawSpeed, this.yawSpeed - this.acceleration * 0.01);
        }

        // Up/Down (P/L)
        if (keysPressed['p'] || keysPressed['P']) {
            this.verticalSpeed = Math.min(this.maxVerticalSpeed, this.verticalSpeed + this.acceleration);
        }
        if (keysPressed['l'] || keysPressed['L']) {
            this.verticalSpeed = Math.max(-this.maxVerticalSpeed, this.verticalSpeed - this.acceleration);
        }

        // Left/Right arrows (ArrowLeft/ArrowRight)
        if (keysPressed['ArrowLeft']) {
            this.periscopeRotationY = Math.min(this.maxPeriscopeRotation, this.periscopeRotationY + this.periscopeRotationSpeed);
        }
        if (keysPressed['ArrowRight']) {
            this.periscopeRotationY = Math.max(-this.maxPeriscopeRotation, this.periscopeRotationY - this.periscopeRotationSpeed);
        }
        // Up/Down arrows (ArrowUp/ArrowDown) - move periscope vertically
        if (keysPressed['ArrowUp']) {
            this.periscopeYOffset = Math.min(this.maxPeriscopeYOffset, this.periscopeYOffset + this.periscopeYSpeed);
        }
        if (keysPressed['ArrowDown']) {
            this.periscopeYOffset = Math.max(-this.maxPeriscopeYOffset, this.periscopeYOffset - this.periscopeYSpeed);
        }

        // Apply periscope rotations and position
        this.periscopeGroup.rotation.y = this.periscopeRotationY;
        this.periscopeGroup.position.y = this.bodyRadius + this.periscopeYOffset;
    }

    // expose window meshes so caller can apply video textures
    getWindowMeshes() {
        return Array.isArray(this.windows) ? this.windows : [];
    }

    // create ring of video screens just inside the hull, aligned with windows
    _createVideoScreens() {
        const screenGeom = new THREE.PlaneGeometry(0.3, 0.2);
        const radius = this.bodyRadius - 0.08; // slightly inside the hull
        const angles = [0, Math.PI / 3, -Math.PI / 3, Math.PI, 2 * Math.PI / 3, -2 * Math.PI / 3];
        angles.forEach((a) => {
            const x = Math.cos(a) * radius;
            const z = Math.sin(a) * radius;
            const mat = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.DoubleSide });
            const screen = new THREE.Mesh(screenGeom, mat);
            screen.position.set(x, 0, z);
            screen.lookAt(new THREE.Vector3(x, 0, z).multiplyScalar(2));
            this.add(screen);
            this.videoScreens.push(screen);
        });
    }

    // assign a shared video texture to all internal screens
    setVideoTexture(tex) {
        if (!tex || !Array.isArray(this.videoScreens)) return;
        this.videoScreens.forEach((screen) => {
            if (screen && screen.material) {
                screen.material.map = tex;
                screen.material.color.set(0xffffff);
                screen.material.transparent = true;
                screen.material.opacity = 1.0;
                screen.material.needsUpdate = true;
            }
        });
    }
}

export { MySubmarine };
import * as THREE from 'three';

/**
 * MyRock: a tessellated rock object with procedural texture and bump mapping
 */
class MyRock extends THREE.Object3D {
    /**
     * @param {object} options: size, detail, rockTexture
     */
    constructor(options = {}) {
        super();
        // Per-rock seed for procedural deformation. Use provided options.seed for deterministic shapes.
        this._shapeSeed = (options.seed !== undefined) ? options.seed : Math.floor(Math.random() * 100000);
        this.type = 'Group';
        const size = options.size || 1;
        const detail = options.detail || 2;  // tessellation segments
        const rockTexture = options.rockTexture || null;
        const bumpTexture = options.bumpTexture || null;

        // Create tessellated rock geometry with subdivisions for detail
        const rockGeom = new THREE.BoxGeometry(size, size, size, 4 + detail * 2, 4 + detail * 2, 4 + detail * 2);
        
        // Add subtle noise-based displacement to make it look more organic
        const posAttr = rockGeom.getAttribute('position');
        const posArray = posAttr.array;
        for (let i = 0; i < posArray.length; i += 3) {
            const x = posArray[i];
            const y = posArray[i + 1];
            const z = posArray[i + 2];
            // Add organic roughness using hash-based noise. Use per-rock seed so each rock differs.
            const noise = this._perlinLike(x * 2, y * 2, z * 2, this._shapeSeed) * 0.15;
            posArray[i] += noise * size;
            posArray[i + 1] += noise * size;
            posArray[i + 2] += noise * size;
        }
        posAttr.needsUpdate = true;
        rockGeom.computeVertexNormals();

        // Generate or reuse shared procedural rock texture and bump map
        if (!MyRock._sharedColorTex) {
            MyRock._sharedColorTex = this._generateRockTexture(512, 512);
        }
        if (!MyRock._sharedBumpTex) {
            MyRock._sharedBumpTex = this._generateRockBump(512, 512);
        }

        // Use provided textures if available, otherwise use shared procedural
        const colorMap = rockTexture || MyRock._sharedColorTex;
        const bumpMap = bumpTexture || MyRock._sharedBumpTex;
        const isShared = !rockTexture && !bumpTexture;

        // Configure texture wrapping and filtering (only needed once for shared)
        if (colorMap && !colorMap.wrapS) {
            colorMap.wrapS = THREE.RepeatWrapping;
            colorMap.wrapT = THREE.RepeatWrapping;
            colorMap.repeat.set(2, 2);
            colorMap.minFilter = THREE.LinearMipMapLinearFilter;
            colorMap.generateMipmaps = true;
        }
        if (bumpMap && !bumpMap.wrapS) {
            bumpMap.wrapS = THREE.RepeatWrapping;
            bumpMap.wrapT = THREE.RepeatWrapping;
            bumpMap.repeat.set(2, 2);
            bumpMap.minFilter = THREE.LinearMipMapLinearFilter;
            bumpMap.generateMipmaps = true;
        }

        let rockMat;
        
        // If using default shared textures, reuse a shared material instance
        if (isShared) {
            if (!MyRock._sharedMaterial) {
                MyRock._sharedMaterial = new THREE.MeshStandardMaterial({
                    color: 0x6b6b6b,
                    map: MyRock._sharedColorTex,
                    bumpMap: MyRock._sharedBumpTex,
                    bumpScale: 0.3,
                    roughness: 0.8,
                    metalness: 0.1,
                    side: THREE.DoubleSide
                });
            }
            rockMat = MyRock._sharedMaterial;
        } else {
            // Custom textures require a unique material
            rockMat = new THREE.MeshStandardMaterial({
                color: 0x6b6b6b,
                map: colorMap,
                bumpMap: bumpMap,
                bumpScale: 0.3,
                roughness: 0.8,
                metalness: 0.1,
                side: THREE.DoubleSide
            });
        }

        const rockMesh = new THREE.Mesh(rockGeom, rockMat);
        this.add(rockMesh);
        this.rockMesh = rockMesh;  // store for later shader application
        this.originalMaterial = rockMat;  // save original material
        this.shaderMaterial = null;  // will be set when shader is applied
    }

    // Apply Perlin noise shader for organic color variation
    applyNoiseShader() {
        if (!this.rockMesh) return;
        
        // If we are using a shared material, we must clone it before modifying it with a shader
        // to avoid applying the shader to ALL rocks.
        if (this.rockMesh.material === MyRock._sharedMaterial) {
            this.rockMesh.material = this.rockMesh.material.clone();
            this.originalMaterial = this.rockMesh.material;
        }
        
        // Save original material if not already saved
        if (!this.originalMaterial) {
            this.originalMaterial = this.rockMesh.material;
        }

        const noiseVert = `
            varying vec3 vPos;
            void main() {
                vPos = position;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `;

        const noiseFrag = `
            uniform float colorAdjust;
            varying vec3 vPos;
            
            // Hash-based noise
            float hash(vec3 p) {
                return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
            }
            
            // Perlin-like noise
            float noise(vec3 p) {
                vec3 i = floor(p);
                vec3 f = fract(p);
                f = f * f * (3.0 - 2.0 * f);
                
                float n000 = hash(i + vec3(0, 0, 0));
                float n100 = hash(i + vec3(1, 0, 0));
                float n010 = hash(i + vec3(0, 1, 0));
                float n110 = hash(i + vec3(1, 1, 0));
                float n001 = hash(i + vec3(0, 0, 1));
                float n101 = hash(i + vec3(1, 0, 1));
                float n011 = hash(i + vec3(0, 1, 1));
                float n111 = hash(i + vec3(1, 1, 1));
                
                float nx0 = mix(n000, n100, f.x);
                float nx1 = mix(n010, n110, f.x);
                float nxy0 = mix(nx0, nx1, f.y);
                
                float nx0z = mix(n001, n101, f.x);
                float nx1z = mix(n011, n111, f.x);
                float nxy1 = mix(nx0z, nx1z, f.y);
                
                return mix(nxy0, nxy1, f.z);
            }
            
            void main() {
                // Multi-scale noise for rocky appearance
                float n1 = noise(vPos * 2.0);
                float n2 = noise(vPos * 5.0);
                float n3 = noise(vPos * 10.0);
                
                float rockyNoise = n1 * 0.5 + n2 * 0.3 + n3 * 0.2;
                
                // Vary color from dark grey to light grey based on noise
                vec3 darkGrey = vec3(0.4, 0.39, 0.38);
                vec3 lightGrey = vec3(0.6, 0.58, 0.56);
                vec3 color = mix(darkGrey, lightGrey, rockyNoise);
                
                // Apply gamma correction adjustment when DOF is on
                color = pow(color, vec3(colorAdjust));
                
                gl_FragColor = vec4(color, 1.0);
            }
        `;

        const shaderUniforms = {
            colorAdjust: { value: 1.0 }
        };
        
        const shaderMat = new THREE.ShaderMaterial({
            uniforms: shaderUniforms,
            vertexShader: noiseVert,
            fragmentShader: noiseFrag,
            side: THREE.DoubleSide
        });

        this.shaderMaterial = shaderMat;
        this.rockMesh.material = shaderMat;
    }

    // Disable shader (restore original material for selection)
    disableShader() {
        if (!this.rockMesh || !this.originalMaterial) return;
        this.rockMesh.material = this.originalMaterial;
    }

    // Re-enable shader
    enableShader() {
        if (!this.rockMesh || !this.shaderMaterial) return;
        this.rockMesh.material = this.shaderMaterial;
    }

    // Generate procedural rock color texture
    _generateRockTexture(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // Base grey-brown rock color
        ctx.fillStyle = '#5a5a5a';
        ctx.fillRect(0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;

        for (let i = 0; i < width * height; i++) {
            const x = i % width;
            const y = Math.floor(i / width);

            // Multi-scale noise matching the shader (scales: 2.0, 5.0, 10.0)
            // Scale down for texture space
            const scale = 0.02; // adjust to match shader frequency
            const n1 = this._perlinLike(x * scale * 2.0, y * scale * 2.0, 0, 0);
            const n2 = this._perlinLike(x * scale * 5.0, y * scale * 5.0, 1, 0);
            const n3 = this._perlinLike(x * scale * 10.0, y * scale * 10.0, 2, 0);
            
            // Combine with same weights as shader: 0.5, 0.3, 0.2
            const rockyNoise = n1 * 0.5 + n2 * 0.3 + n3 * 0.2;

            // Lighter grey range for better visibility
            const darkGrey = [170, 127, 125];   // 0.51 * 255 ≈ 130
            const lightGrey = [210, 175, 170];  // 0.71 * 255 ≈ 180
            
            // Mix between dark and light based on noise (0 to 1)
            const t = (rockyNoise + 0.5); // noise is -0.5 to 0.5, convert to 0 to 1
            const r = Math.floor(darkGrey[0] + (lightGrey[0] - darkGrey[0]) * t);
            const g = Math.floor(darkGrey[1] + (lightGrey[1] - darkGrey[1]) * t);
            const b = Math.floor(darkGrey[2] + (lightGrey[2] - darkGrey[2]) * t);

            const idx = i * 4;
            data[idx] = Math.max(0, Math.min(255, r));
            data[idx + 1] = Math.max(0, Math.min(255, g));
            data[idx + 2] = Math.max(0, Math.min(255, b));
            data[idx + 3] = 255;
        }

        ctx.putImageData(imageData, 0, 0);

        const tex = new THREE.CanvasTexture(canvas);
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipMapLinearFilter;
        tex.generateMipmaps = true;
        return tex;
    }

    // Generate procedural rock bump map
    _generateRockBump(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;

        for (let i = 0; i < width * height; i++) {
            const x = i % width;
            const y = Math.floor(i / width);

            // Higher frequency noise for fine rocky surface detail
            const n1 = this._perlinLike(x * 0.03, y * 0.03, 2, 0);
            const n2 = this._perlinLike(x * 0.08, y * 0.08, 3, 0);
            const bump = (n1 * 0.5 + n2 * 0.5) * 0.5;

            // Center around 0.5 (neutral grey = no bump)
            const value = Math.floor(127 + bump * 127);

            const idx = i * 4;
            data[idx] = value;
            data[idx + 1] = value;
            data[idx + 2] = value;
            data[idx + 3] = 255;
        }

        ctx.putImageData(imageData, 0, 0);

        const tex = new THREE.CanvasTexture(canvas);
        tex.magFilter = THREE.LinearFilter;
        return tex;
    }

    // Simple hash-based Perlin-like noise
    _perlinLike(x, y, z, seed) {
        const xi = Math.floor(x) + seed * 73;
        const yi = Math.floor(y) + seed * 97;
        const zi = Math.floor(z) + seed * 113;
        const xf = x - Math.floor(x);
        const yf = y - Math.floor(y);

        // 2D hash for simplicity (ignore z for now)
        const n00 = Math.sin(xi * 12.9898 + yi * 78.233) * 43758.5453;
        const n10 = Math.sin((xi + 1) * 12.9898 + yi * 78.233) * 43758.5453;
        const n01 = Math.sin(xi * 12.9898 + (yi + 1) * 78.233) * 43758.5453;
        const n11 = Math.sin((xi + 1) * 12.9898 + (yi + 1) * 78.233) * 43758.5453;

        const u = xf * xf * (3 - 2 * xf);
        const v = yf * yf * (3 - 2 * yf);

        const nx0 = (n00 % 1) + 0.5;
        const nx1 = (n10 % 1) + 0.5;
        const n0 = nx0 + u * ((n00 % 1) + 0.5 - nx0);
        const n1 = nx1 + u * ((n10 % 1) + 0.5 - nx1);
        return (n0 + v * (n1 - n0)) - 0.5;
    }
}

export { MyRock };
import * as THREE from 'three';
import { VentParticleShader } from './shaders/VentParticleShader.js';

export class MyVent extends THREE.Object3D {
    constructor({ count = 50000, radius = 0.25, height = 10.0, position = new THREE.Vector3(0, 0, 0) } = {}) {
        super();

        this.count = count;
        this.originalCount = count;
        this.radius = radius;
        this.height = height;
        this.currentLOD = 'high'; // 'high' or 'low'

        const textureLoader = new THREE.TextureLoader();
        const bubbleMap = textureLoader.load('textures/snowflake1.png');
        bubbleMap.colorSpace = THREE.SRGBColorSpace;

        const geometry = new THREE.BufferGeometry();

        // random seeds per particle
        const seeds = new Float32Array(count * 4);
        for (let i = 0; i < count; i++) {
            const r = Math.sqrt(Math.random()) * radius; // denser at center
            const a = Math.random() * Math.PI * 2;
            const x = Math.cos(a) * r;
            const z = Math.sin(a) * r;
            const life = Math.random();
            seeds[i * 4 + 0] = x;
            seeds[i * 4 + 1] = z;
            seeds[i * 4 + 2] = life; // initial phase within lifetime
            seeds[i * 4 + 3] = Math.random(); // noise seed
        }
        geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));

        // dummy position attribute (points use gl_PointCoord)
        const positions = new Float32Array(count * 3);
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        const shader = VentParticleShader;
        const material = new THREE.ShaderMaterial({
            vertexShader: shader.vertexShader,
            fragmentShader: shader.fragmentShader,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            uniforms: {
                uTime: { value: 0 },
                uHeight: { value: height },
                uRiseSpeed: { value: 1.5 },
                uTurbulence: { value: 0.15 },
                uColor: { value: new THREE.Color(0.72, 0.85, 1.0) },
                uAlpha: { value: 0.6 },
                uMap: { value: bubbleMap }
            }
        });

        const points = new THREE.Points(geometry, material);
        points.frustumCulled = false;
        points.renderOrder = 2;
        points.position.y = height; // Start particles at top of vent

        this.add(points);
        this.points = points;

        // Create vent structure (rough cylinder base + cone chimney)
        this._createRoughCylinder(this.radius, this.height);

        this.position.copy(position);
    }

    update(t) {
        const mat = this.points.material;
        mat.uniforms.uTime.value = t;
    }

    _createRoughCylinder(baseRadius, height) {
        // Create cylinder geometry
        const geometry = new THREE.CylinderGeometry(
            baseRadius * 0.95,  // slightly tapered top
            baseRadius,         // bottom radius
            height,
            16,             // radial segments
            8,              // height segments
            false           // not open ended
        );

        // Apply displacement to make it rough
        const posAttr = geometry.getAttribute('position');
        const posArray = posAttr.array;
        
        for (let i = 0; i < posArray.length; i += 3) {
            const x = posArray[i];
            const y = posArray[i + 1];
            const z = posArray[i + 2];
            
            const angle = Math.atan2(z, x);
            const radius = Math.sqrt(x * x + z * z);
            
            // Multi-frequency noise for rough surface - thinner bands with more rotations
            const noise1 = Math.sin(angle * 12.0 + y * 3.0) * 0.10;  // more rotations (12 instead of 5)
            const noise2 = Math.sin(angle * 24.0 + y * 7.0) * 0.06;  // more rotations (24 instead of 11)
            const noise3 = Math.sin(angle * 35.0 - y * 2.0) * 0.04;  // more rotations (35 instead of 17)
            const noise4 = Math.sin(angle * 48.0 + y * 4.5) * 0.02;  // more rotations (48 instead of 23)
            
            const totalNoise = noise1 + noise2 + noise3 + noise4;
            const newRadius = radius + totalNoise;
            
            posArray[i] = Math.cos(angle) * newRadius;
            posArray[i + 2] = Math.sin(angle) * newRadius;
            
            // Add vertical bumps - increased
            posArray[i + 1] += Math.sin(angle * 7.0) * 0.06;
        }
        
        posAttr.needsUpdate = true;
        geometry.computeVertexNormals();

        // Generate procedural rock texture and bump map (same as MyRock)
        const rockColorTex = this._generateRockTexture(512, 512);
        const rockBumpTex = this._generateRockBump(512, 512);

        // Configure texture wrapping and filtering
        // Cylinders need different repeat values than rocks (which are boxes)
        rockColorTex.wrapS = THREE.RepeatWrapping;
        rockColorTex.wrapT = THREE.RepeatWrapping;
        rockColorTex.repeat.set(3, 8); // horizontal wraps around, vertical stretches along height
        rockColorTex.minFilter = THREE.LinearMipMapLinearFilter;
        rockColorTex.generateMipmaps = true;

        rockBumpTex.wrapS = THREE.RepeatWrapping;
        rockBumpTex.wrapT = THREE.RepeatWrapping;
        rockBumpTex.repeat.set(3, 8); // match color texture repeat
        rockBumpTex.minFilter = THREE.LinearMipMapLinearFilter;
        rockBumpTex.generateMipmaps = true;

        const material = new THREE.MeshStandardMaterial({
            color: 0x6b6b6b,
            map: rockColorTex,
            bumpMap: rockBumpTex,
            bumpScale: 0.3,
            roughness: 0.8,
            metalness: 0.1,
            side: THREE.DoubleSide
        });

        const cylinderMesh = new THREE.Mesh(geometry, material);
        cylinderMesh.position.y = height / 2;
        cylinderMesh.castShadow = true;
        cylinderMesh.receiveShadow = true;

        this.add(cylinderMesh);
        this.cylinderMesh = cylinderMesh;
    }

    setLOD(level) {
        if (this.currentLOD === level) return;
        this.currentLOD = level;
        
        const newCount = level === 'high' ? this.originalCount : Math.floor(this.originalCount * 0.25);
        if (newCount === this.count) return;
        
        this.count = newCount;
        this._rebuildGeometry();
    }

    _rebuildGeometry() {
        const geometry = new THREE.BufferGeometry();
        const seeds = new Float32Array(this.count * 4);
        for (let i = 0; i < this.count; i++) {
            const r = Math.sqrt(Math.random()) * this.radius;
            const a = Math.random() * Math.PI * 2;
            const x = Math.cos(a) * r;
            const z = Math.sin(a) * r;
            const life = Math.random();
            seeds[i * 4 + 0] = x;
            seeds[i * 4 + 1] = z;
            seeds[i * 4 + 2] = life;
            seeds[i * 4 + 3] = Math.random();
        }
        geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
        const positions = new Float32Array(this.count * 3);
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        
        if (this.points.geometry) this.points.geometry.dispose();
        this.points.geometry = geometry;
    }

    // Generate procedural rock color texture (same as MyRock)
    _generateRockTexture(width, height) {
        const canvas = document.createElement('canvas');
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
            const scale = 0.02;
            const n1 = this._perlinLike(x * scale * 2.0, y * scale * 2.0, 0, 0);
            const n2 = this._perlinLike(x * scale * 5.0, y * scale * 5.0, 1, 0);
            const n3 = this._perlinLike(x * scale * 10.0, y * scale * 10.0, 2, 0);
            
            // Combine with same weights as shader: 0.5, 0.3, 0.2
            const rockyNoise = n1 * 0.5 + n2 * 0.3 + n3 * 0.2;

            // Lighter grey range for better visibility - brighter than default
            const darkGrey = [185, 145, 140];   // Lighter base
            const lightGrey = [225, 195, 190];  // Lighter highlights
            
            // Mix between dark and light based on noise (0 to 1)
            const t = (rockyNoise + 0.5);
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
            const scale = 0.04;
            const n = this._perlinLike(x * scale, y * scale, 3, 0);
            
            // Map to grayscale (lighter = raised)
            const val = Math.floor((n + 0.5) * 255);
            const idx = i * 4;
            data[idx] = Math.max(0, Math.min(255, val));
            data[idx + 1] = Math.max(0, Math.min(255, val));
            data[idx + 2] = Math.max(0, Math.min(255, val));
            data[idx + 3] = 255;
        }

        ctx.putImageData(imageData, 0, 0);

        const tex = new THREE.CanvasTexture(canvas);
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipMapLinearFilter;
        tex.generateMipmaps = true;
        return tex;
    }

    // Simple hash-based noise (same as MyRock)
    _perlinLike(x, y, z, seed) {
        const X = Math.floor(x) + seed * 374761393;
        const Y = Math.floor(y) + seed * 668265263;
        const Z = Math.floor(z) + seed * 1013904223;
        
        const hash = (X * 1619 + Y * 31337 + Z * 6971) & 0x7fffffff;
        return (hash / 0x7fffffff) - 0.5;
    }
}

import * as THREE from 'three';

/**
 * MyRock: A flatter, grey stone with LOD support.
 * Distance < 15: Detailed shader displacement.
 * Distance > 15: Simple block, but with the SAME shader pattern.
 */
class MyRock extends THREE.Object3D {
    /**
     * @param {object} options: size, detail, seed
     */
    constructor(options = {}) {
        super();
        this.type = 'Group';
        
        this._shapeSeed = (options.seed !== undefined) ? options.seed : Math.floor(Math.random() * 100000);
        const size = options.size || 1;
        const detail = options.detail || 2; 

        // ---------------------------------------------------------
        // 1. Define the Shader Material (Used by BOTH LODs)
        // ---------------------------------------------------------
        const rockMat = new THREE.ShaderMaterial({
            uniforms: {
                uScale: { value: 2.0 },
                uColorDark: { value: new THREE.Color(0x757575) },
                uColorLight: { value: new THREE.Color(0x999999) },
                uLightDir: { value: new THREE.Vector3(0.5, 1.0, 0.75).normalize() }
            },
            vertexShader: `
                varying vec3 vPos;
                varying vec3 vNormal;
                void main() {
                    vPos = position;
                    vNormal = normalize(normalMatrix * normal);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uScale;
                uniform vec3 uColorDark;
                uniform vec3 uColorLight;
                uniform vec3 uLightDir;
                varying vec3 vPos;
                varying vec3 vNormal;
                
                float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
                
                float noise(vec3 p) {
                    vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
                    float n000 = hash(i + vec3(0,0,0)); float n100 = hash(i + vec3(1,0,0));
                    float n010 = hash(i + vec3(0,1,0)); float n110 = hash(i + vec3(1,1,0));
                    float n001 = hash(i + vec3(0,0,1)); float n101 = hash(i + vec3(1,0,1));
                    float n011 = hash(i + vec3(0,1,1)); float n111 = hash(i + vec3(1,1,1));
                    float nx0 = mix(n000, n100, f.x); float nx1 = mix(n010, n110, f.x); float nxy0 = mix(nx0, nx1, f.y);
                    float nx0z = mix(n001, n101, f.x); float nx1z = mix(n011, n111, f.x); float nxy1 = mix(nx0z, nx1z, f.y);
                    return mix(nxy0, nxy1, f.z);
                }

                void main() {
                    vec3 p = vPos * uScale;
                    // Vein Logic
                    float n1 = noise(p); float n2 = noise(p * 2.5);
                    float ridge1 = 1.0 - abs(n1 * 2.0 - 1.0); float ridge2 = 1.0 - abs(n2 * 2.0 - 1.0);
                    float veinPattern = smoothstep(0.8, 0.95, ridge1 * 0.6 + ridge2 * 0.4);
                    
                    // Mix Colors
                    vec3 baseColor = mix(uColorDark, uColorLight, veinPattern);
                    
                    // Simple Lighting
                    float diffuse = max(dot(vNormal, uLightDir), 0.0);
                    // Add some ambient light so it's not pitch black in shadows
                    gl_FragColor = vec4(baseColor * (diffuse + 0.4), 1.0);
                }
            `,
            side: THREE.DoubleSide
        });

        // ---------------------------------------------------------
        // 2. High Detail Mesh (LOD 0)
        // ---------------------------------------------------------
        const highGeom = new THREE.BoxGeometry(size, size * 0.6, size, 4 + detail * 2, 4 + detail * 2, 4 + detail * 2);

        // Apply CPU displacement (Noise)
        const posAttr = highGeom.getAttribute('position');
        const posArray = posAttr.array;
        for (let i = 0; i < posArray.length; i += 3) {
            const x = posArray[i];
            const y = posArray[i + 1];
            const z = posArray[i + 2];
            const noiseVal = this._perlinLike(x * 2, y * 2, z * 2, this._shapeSeed) * 0.1;
            posArray[i] += noiseVal * size;
            posArray[i + 1] += noiseVal * size;
            posArray[i + 2] += noiseVal * size;
        }
        posAttr.needsUpdate = true;
        highGeom.computeVertexNormals();

        const highMesh = new THREE.Mesh(highGeom, rockMat);
        highMesh.castShadow = true;
        highMesh.receiveShadow = true;

        // ---------------------------------------------------------
        // 3. Low Detail Mesh (LOD 1)
        // ---------------------------------------------------------
        // Simple cube, but using the SAME ShaderMaterial (rockMat)
        const lowGeom = new THREE.BoxGeometry(size, size * 0.6, size);
        const lowMesh = new THREE.Mesh(lowGeom, rockMat);
        
        lowMesh.castShadow = true;
        lowMesh.receiveShadow = true;

        // ---------------------------------------------------------
        // 4. Setup LOD
        // ---------------------------------------------------------
        this.lod = new THREE.LOD();
        this.lod.addLevel(highMesh, 0);  // High detail (0m+)
        this.lod.addLevel(lowMesh, 15);  // Low detail (15m+)

        this.add(this.lod);
    }

    _perlinLike(x, y, z, seed) {
        const xi = Math.floor(x) + seed * 73;
        const yi = Math.floor(y) + seed * 97;
        const xf = x - Math.floor(x);
        const yf = y - Math.floor(y);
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
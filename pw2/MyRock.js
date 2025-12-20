import * as THREE from 'three';

/**
 * MyRock: A flatter, grey stone with very subtle, low-contrast veins.
 */
class MyRock extends THREE.Object3D {
    /**
     * @param {object} options: size, detail, seed
     */
    constructor(options = {}) {
        super();
        this.type = 'Group';
        
        // Options
        this._shapeSeed = (options.seed !== undefined) ? options.seed : Math.floor(Math.random() * 100000);
        const size = options.size || 1;
        const detail = options.detail || 2; 

        // 1. Create Geometry - Flattened height
        const rockGeom = new THREE.BoxGeometry(size, size * 0.6, size, 4 + detail * 2, 4 + detail * 2, 4 + detail * 2);

        // 2. CPU-Side Displacement
        const posAttr = rockGeom.getAttribute('position');
        const posArray = posAttr.array;
        
        for (let i = 0; i < posArray.length; i += 3) {
            const x = posArray[i];
            const y = posArray[i + 1];
            const z = posArray[i + 2];
            
            const noise = this._perlinLike(x * 2, y * 2, z * 2, this._shapeSeed) * 0.1;
            
            posArray[i] += noise * size;
            posArray[i + 1] += noise * size;
            posArray[i + 2] += noise * size;
        }
        
        posAttr.needsUpdate = true;
        rockGeom.computeVertexNormals();

        // 3. Shader Material
        const rockMat = new THREE.ShaderMaterial({
            uniforms: {
                uScale: { value: 2.0 },
                // Base: Medium Grey
                uColorDark: { value: new THREE.Color(0x757575) },
                // Veins: CHANGED to Medium-Light Grey (0x999999) 
                // This is much closer to the base color, making the veins very subtle.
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

                float hash(vec3 p) {
                    return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
                }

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
                    vec3 p = vPos * uScale;

                    // --- VEIN GENERATION ---
                    float n1 = noise(p);
                    float n2 = noise(p * 2.5);

                    // Create Ridges
                    float ridge1 = 1.0 - abs(n1 * 2.0 - 1.0);
                    float ridge2 = 1.0 - abs(n2 * 2.0 - 1.0);
                    
                    float veinPattern = ridge1 * 0.6 + ridge2 * 0.4;
                    veinPattern = smoothstep(0.8, 0.95, veinPattern);
                    
                    // --- COLORS ---
                    vec3 baseColor = mix(uColorDark, uColorLight, veinPattern);
                    
                    // Lighting
                    float diffuse = max(dot(vNormal, uLightDir), 0.0);
                    vec3 ambient = vec3(0.4); 
                    
                    vec3 finalColor = baseColor * (diffuse + ambient);
                    
                    gl_FragColor = vec4(finalColor, 1.0);
                }
            `,
            side: THREE.DoubleSide
        });

        const rockMesh = new THREE.Mesh(rockGeom, rockMat);
        this.add(rockMesh);
        this.rockMesh = rockMesh;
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
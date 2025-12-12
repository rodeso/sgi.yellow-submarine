import * as THREE from 'three';

export class MyVent extends THREE.Object3D {
    constructor({ count = 50000, radius = 0.25, height = 4.0, position = new THREE.Vector3(0, 0, 0) } = {}) {
        super();

        this.count = count;
        this.radius = radius;
        this.height = height;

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

        const vertexShader = `
            uniform float uTime;
            uniform float uHeight;
            uniform float uRiseSpeed;
            uniform float uTurbulence;
            attribute vec4 seed; // x,z, lifePhase, noiseSeed

            // Simple hash-based noise
            float hash(float n) { return fract(sin(n) * 43758.5453123); }
            float noise(vec3 p) {
                vec3 i = floor(p);
                vec3 f = fract(p);
                f = f*f*(3.0-2.0*f);
                float n = dot(i, vec3(1.0, 57.0, 113.0));
                return mix(mix(mix(hash(n+0.0), hash(n+1.0), f.x),
                               mix(hash(n+57.0), hash(n+58.0), f.x), f.y),
                           mix(mix(hash(n+113.0), hash(n+114.0), f.x),
                               mix(hash(n+170.0), hash(n+171.0), f.x), f.y), f.z);
            }

            void main() {
                float phase = fract(seed.z + uTime * 0.12); // 0..1 lifetime
                float y = phase * uHeight;

                // spawn ring base using seed.xz
                vec3 p = vec3(seed.x, 0.0, seed.y);

                // helical curl + fractal wobble to break linearity
                float curl = noise(vec3(p.x * 1.7, y * 0.35 + seed.w * 8.0 + uTime * 0.4, p.z * 1.7));
                float curl2 = noise(vec3(p.x * 0.9 + 13.1, y * 0.6 + seed.w * 3.7 + uTime * 0.9, p.z * 0.9 + 7.3));
                float angle = (curl * 2.0 + curl2) * 3.14159 * 2.0;
                float swirl = uTurbulence * (0.15 + 0.85 * phase);
                p.x += cos(angle) * swirl;
                p.z += sin(angle) * swirl;

                // add height-dependent lateral drift (underwater current)
                vec2 wind = vec2(sin(uTime * 0.2 + seed.w * 6.0), cos(uTime * 0.27 + seed.w * 4.0));
                p.x += wind.x * 0.15 * phase * phase;
                p.z += wind.y * 0.10 * phase * phase;

                // vertical rise with slight non-linear acceleration
                p.y = y + phase * uRiseSpeed * (0.15 + 0.1 * curl2);

                // subtle outward expansion with height
                float expand = 0.12 * phase;
                p.x *= (1.0 + expand);
                p.z *= (1.0 + expand);

                gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                // size fades in and out with lifetime
                float size = mix(0.0, 10.0, smoothstep(0.0, 0.18, phase)) * (1.0 - smoothstep(0.65, 1.0, phase));
                gl_PointSize = size;
            }
        `;

        const fragmentShader = `
            precision mediump float;
            uniform vec3 uColor;
            uniform float uAlpha;
            void main() {
                vec2 uv = gl_PointCoord * 2.0 - 1.0;
                float d = dot(uv, uv);
                float falloff = smoothstep(1.0, 0.0, d);
                float edge = smoothstep(0.9, 1.0, d);
                vec3 col = uColor;
                float a = uAlpha * falloff * (1.0 - edge);
                if (a < 0.01) discard;
                gl_FragColor = vec4(col, a);
            }
        `;

        const material = new THREE.ShaderMaterial({
            vertexShader,
            fragmentShader,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            uniforms: {
                uTime: { value: 0 },
                uHeight: { value: height },
                uRiseSpeed: { value: 1.5 },
                uTurbulence: { value: 0.35 },
                uColor: { value: new THREE.Color(0.2, 0.25, 0.3) },
                uAlpha: { value: 0.45 }
            }
        });

        const points = new THREE.Points(geometry, material);
        points.frustumCulled = false;
        points.renderOrder = 2;

        this.add(points);
        this.points = points;

        this.position.copy(position);
    }

    update(t) {
        const mat = this.points.material;
        mat.uniforms.uTime.value = t;
    }
}

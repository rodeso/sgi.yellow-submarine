import * as THREE from 'three';

const WaterCeilingShader = {

    name: 'WaterCeilingShader',

    uniforms: {
        'time': { value: 0.0 },
        'color': { value: null },         
        'colorShallow': { value: null },  
        'opacity': { value: 0.6 },
        'waveAmp': { value: 0.04 },
        'waveFreq': { value: 1.2 },
        'speed': { value: 0.4 },
        'waveScale': { value: 6.0 },
        'lightDir': { value: null },
        'specular': { value: 1.0 },
        'shininess': { value: 50.0 }
    },

    vertexShader: /* glsl */`
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying float vHeight; 

        uniform float time;
        uniform float waveAmp;
        uniform float waveFreq;
        uniform float speed;
        uniform float waveScale;

        void calculateWave(vec2 p, inout float h, inout float dx, inout float dy) {
            float t = time * speed;
            
            // Wave 1
            float w1 = (p.x * waveFreq) + t;
            h += sin(w1) * waveAmp;
            dx += cos(w1) * waveAmp * waveFreq; 
            
            // Wave 2
            float w2 = (p.y * (waveFreq * 0.7)) + t * 1.3;
            h += sin(w2) * (waveAmp * 0.6);
            dy += cos(w2) * (waveAmp * 0.6) * (waveFreq * 0.7);

            // Wave 3 (diagonal)
            float w3 = (p.x * 0.5 + p.y * 0.3) * (waveFreq * 1.4) + t * 0.6;
            h += sin(w3) * (waveAmp * 0.25);
            dx += cos(w3) * (waveAmp * 0.25) * (waveFreq * 1.4) * 0.5;
            dy += cos(w3) * (waveAmp * 0.25) * (waveFreq * 1.4) * 0.3;
        }

        void main() {
            vUv = uv;

            vec2 p = (vUv - 0.5) * waveScale;
            
            float h = 0.0;
            float dx = 0.0;
            float dy = 0.0;
            
            calculateWave(p, h, dx, dy);
            vHeight = h;

            vec3 pos = position;
            vec3 localNormal = normal; 
            pos += -localNormal * h;

            // Recalculate normal based on wave slope
            vec3 perturbedNormal = normalize(vec3(dx, dy, 1.0)); 
            vNormal = normalize(normalMatrix * perturbedNormal);
            
            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            vViewPos = -mvPosition.xyz;

            gl_Position = projectionMatrix * mvPosition;
        }
    `,

    fragmentShader: /* glsl */`
        // REMOVED "precision mediump float;" to allow Three.js to handle precision automatically
        
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying float vHeight;

        uniform vec3 color;        
        uniform vec3 colorShallow; 
        uniform float opacity;
        uniform vec3 lightDir;
        uniform float specular;
        uniform float shininess;
        uniform float waveAmp;

        void main() {
            vec3 N = normalize(vNormal);
            vec3 L = normalize(lightDir);
            vec3 V = normalize(vViewPos);

            // Diffuse Lighting
            float diff = max(dot(N, L), 0.0);

            // Specular Lighting
            vec3 H = normalize(L + V);
            float specFactor = pow(max(dot(N, H), 0.0), shininess);
            float spec = specFactor * specular;

            // Color Mixing
            float mixFactor = (vHeight / (waveAmp * 2.0)) + 0.5;
            mixFactor = clamp(mixFactor, 0.0, 1.0);
            
            vec3 finalColor = mix(color, colorShallow, mixFactor * 0.7);

            // Lighting
            vec3 lighting = finalColor * (0.4 + 0.6 * diff) + vec3(1.0) * spec * 0.8;

            // Fresnel
            float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.0);
            
            float finalAlpha = opacity + (mixFactor * 0.2) + (fresnel * 0.2);

            gl_FragColor = vec4(lighting, clamp(finalAlpha, 0.0, 1.0));
        }
    `
};

export { WaterCeilingShader };
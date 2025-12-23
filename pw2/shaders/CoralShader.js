import * as THREE from 'three';

const CoralShader = {
  name: 'CoralShader',
  uniforms: {
    'uScale': { value: 3.0 },
    'uSeed': { value: 0.0 },
    'uTime': { value: 0.0 },
    'uColors': { value: [
        new THREE.Color(0x000000),
        new THREE.Color(0x000000),
        new THREE.Color(0x000000),
        new THREE.Color(0x000000),
        new THREE.Color(0x000000)
    ]},
    'uMap': { value: null }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    varying vec3 vColor; 

    void main() {
      vUv = uv;
      vColor = color; 
      
      vec3 transformed = position;

      // --- BRANCH SHAPING & THICKNESS ---
      // 1. Calculate a sine wave curve along the branch length (Y axis 0.0 to 1.0)
      //    This makes it bulge in the middle (0.5) and taper at ends (0.0, 1.0).
      float shapeFactor = sin(transformed.y * 3.14159);

      // 2. Apply Thickness
      //    Previous: mix(0.7, 1.5) -> Too thin for 0.02 radius geometry.
      //    New: mix(1.2, 3.0) -> Base is thicker, Center is VERY thick.
      float thickness = mix(1.2, 3.0, shapeFactor);

      // 3. Apply Displacement (Mimicking your old material's displacementScale: 0.04)
      //    We add a little bit of the shapeFactor to the thickness itself 
      //    to act as a low-cost organic displacement.
      thickness += shapeFactor * 0.2; 

      // Apply to Width (X) and Depth (Z)
      transformed.x *= thickness;
      transformed.z *= thickness;

      // --- INSTANCING SUPPORT ---
      #ifdef USE_INSTANCING
        transformed = (instanceMatrix * vec4(transformed, 1.0)).xyz;
      #endif

      // --- POSITIONING ---
      vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: /* glsl */`
    precision mediump float;
    
    uniform float uScale;
    uniform float uSeed;
    uniform vec3 uColors[5]; 
    uniform sampler2D uMap;

    varying vec2 vUv;
    varying vec3 vColor;
    
    // --- Perlin Noise Functions ---
    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
    vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

    float snoise(vec3 v) {
        const vec2 C = vec2(1.0/6.0, 1.0/3.0);
        const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
        vec3 i  = floor(v + dot(v, C.yyy));
        vec3 x0 = v - i + dot(i, C.xxx);
        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min(g.xyz, l.zxy);
        vec3 i2 = max(g.xyz, l.zxy);
        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy;
        vec3 x3 = x0 - D.yyy;
        i = mod289(i);
        vec4 p = permute(permute(permute(
        i.z + vec4(0.0, i1.z, i2.z, 1.0))
        + i.y + vec4(0.0, i1.y, i2.y, 1.0))
        + i.x + vec4(0.0, i1.x, i2.x, 1.0));
        float n_ = 0.142857142857;
        vec3 ns = n_ * D.wyz - D.xzx;
        vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_);
        vec4 x = x_ *ns.x + ns.yyyy;
        vec4 y = y_ *ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x) - abs(y);
        vec4 b0 = vec4(x.xy, y.xy);
        vec4 b1 = vec4(x.zw, y.zw);
        vec4 s0 = floor(b0)*2.0 + 1.0;
        vec4 s1 = floor(b1)*2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));
        vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
        vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
        vec3 p0 = vec3(a0.xy, h.x);
        vec3 p1 = vec3(a0.zw, h.y);
        vec3 p2 = vec3(a1.xy, h.z);
        vec3 p3 = vec3(a1.zw, h.w);
        vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
        p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
        vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
        m = m * m;
        return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
    }

    void main() {
      vec4 texColor = texture2D(uMap, vUv);

      float n1 = snoise(vec3(vUv * uScale, uSeed));
      float n2 = snoise(vec3(vUv * uScale * 2.0, uSeed + 100.0));
      float noise = (n1 * 0.6 + n2 * 0.4) * 0.5 + 0.5;
      noise = clamp(noise, 0.0, 1.0);

      float t = noise * 4.0; 
      int i = int(floor(t));
      float f = fract(t);
      f = f * f * (3.0 - 2.0 * f); 

      vec3 noiseColor = uColors[0];
      if(i == 0) noiseColor = mix(uColors[0], uColors[1], f);
      else if(i == 1) noiseColor = mix(uColors[1], uColors[2], f);
      else if(i == 2) noiseColor = mix(uColors[2], uColors[3], f);
      else if(i >= 3) noiseColor = mix(uColors[3], uColors[4], f);

      vec3 finalColor = noiseColor * texColor.r * vColor;
      
      gl_FragColor = vec4(finalColor, 1.0);
    }
  `
};

export { CoralShader };
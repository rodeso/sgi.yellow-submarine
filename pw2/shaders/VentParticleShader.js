/**
 * Vent Particle Shader
 * GPU-based particle system for hydrothermal vent bubbles
 */

const VentParticleShader = {

	name: 'VentParticleShader',

	uniforms: {
		'uTime': { value: 0 },
		'uHeight': { value: 4.0 },
		'uRiseSpeed': { value: 1.5 },
		'uTurbulence': { value: 0.15 },
		'uColor': { value: null },
		'uAlpha': { value: 0.6 },
		'uMap': { value: null }
	},

	vertexShader: /* glsl */`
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
			// size fades in and out with lifetime - bigger for bubble appearance
			float size = mix(0.0, 22.0, smoothstep(0.0, 0.18, phase)) * (1.0 - smoothstep(0.65, 1.0, phase));
			gl_PointSize = size;
		}
	`,

	fragmentShader: /* glsl */`
		precision mediump float;
		uniform vec3 uColor;
		uniform float uAlpha;
		uniform sampler2D uMap;
		
		void main() {
			vec2 uv = gl_PointCoord;
			vec4 tex = texture2D(uMap, uv);
			// softly gate outside the sprite to avoid square artifacts
			float mask = smoothstep(0.0, 1.0, tex.a);
			vec2 cir = uv * 2.0 - 1.0;
			float falloff = smoothstep(1.0, 0.0, dot(cir, cir));
			float alpha = uAlpha * mask * falloff;
			if (alpha < 0.01) discard;
			gl_FragColor = vec4(uColor * tex.rgb, alpha);
		}
	`

};

export { VentParticleShader };

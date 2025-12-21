/**
 * Shield Glow Shader
 * Creates a Fresnel-style rim lighting effect for the submarine shield
 */

const ShieldShader = {

	name: 'ShieldShader',

	uniforms: {
		'c': { value: 1.0 },           // Intensity coefficient
		'p': { value: 1.4 },           // Power/falloff
		'glowColor': { value: null }   // Glow color
	},

	vertexShader: /* glsl */`
		uniform float c;
		uniform float p;
		varying float intensity;
		
		void main() {
			vec3 vNormal = normalize( normalMatrix * normal );
			vec3 vViewPosition = - ( modelViewMatrix * vec4( position, 1.0 ) ).xyz;
			vec3 vView = normalize( vViewPosition );
			intensity = pow( c - dot(vNormal, vView), p );
			
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
		}
	`,

	fragmentShader: /* glsl */`
		uniform vec3 glowColor;
		varying float intensity;
		
		void main() {
			vec3 glow = glowColor * intensity;
			gl_FragColor = vec4( glow, 1.0 );
		}
	`

};

export { ShieldShader };

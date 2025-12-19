/**
 * Periscope HUD shader
 * Combines camera view with DOF, color tint, lens scratches, crosshair, and circular vignette
 */

const PeriscopeShader = {

	name: 'PeriscopeShader',

	uniforms: {

		'tDiffuse': { value: null },        // Base scene render
		'tScratches': { value: null },      // Lens scratches/dirt texture
		'tCrosshair': { value: null },      // Crosshair texture
		'tintColor': { value: null },       // Color tint (greenish/yellowish)
		'tintStrength': { value: 0.3 },     // How strong the tint is (0-1)
		'vignetteSize': { value: 0.8 },     // Size of the circular viewport (0-1)
		'vignetteSoftness': { value: 0.1 }, // Softness of the edge
		'scratchesIntensity': { value: 0.5 }, // Intensity of scratches
		'crosshairIntensity': { value: 0.8 }, // Intensity of crosshair
		'aspectRatio': { value: 1.0 },      // Aspect ratio (width/height) for circular vignette

	},

	vertexShader: /* glsl */`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,

	fragmentShader: /* glsl */`

		uniform sampler2D tDiffuse;
		uniform sampler2D tScratches;
		uniform sampler2D tCrosshair;
		uniform vec3 tintColor;
		uniform float tintStrength;
		uniform float vignetteSize;
		uniform float vignetteSoftness;
		uniform float scratchesIntensity;
		uniform float crosshairIntensity;
		uniform float aspectRatio;

		varying vec2 vUv;

		void main() {

			// Get base color from scene
			vec4 color = texture2D( tDiffuse, vUv );

			// Calculate distance from center for circular vignette
			// Account for aspect ratio to make a true circle
			vec2 center = vec2( 0.5, 0.5 );
			vec2 uv = vUv - center;
			uv.x *= aspectRatio;
			float dist = length( uv );

			// Circular clip with hard cutoff (periscope effect)
			// Everything outside vignetteSize is completely black
			float vignetteEdge = vignetteSize;
			float vignette = smoothstep( vignetteEdge + vignetteSoftness, vignetteEdge, dist );

			// Apply color tint (greenish/yellowish for periscope)
			vec3 tintedColor = mix( color.rgb, color.rgb * tintColor, tintStrength );

			// Add lens scratches/dirt (only visible inside the circle)
			vec4 scratches = texture2D( tScratches, vUv );
			tintedColor = mix( tintedColor, tintedColor * (1.0 - scratches.r * scratchesIntensity), scratches.a );

			// Add crosshair overlay (only visible inside the circle)
			vec4 crosshair = texture2D( tCrosshair, vUv );
			tintedColor = mix( tintedColor, crosshair.rgb, crosshair.a * crosshairIntensity );

			// Apply circular vignette gradient at the edge
			vec3 finalColor = tintedColor * vignette;
			
			// Hard cutoff - if outside the circle, make it completely black
			// This is done AFTER text is applied so text can be visible near edges
			if ( dist > vignetteEdge + vignetteSoftness ) {
				finalColor = vec3( 0.0, 0.0, 0.0 );
			}

			gl_FragColor = vec4( finalColor, 1.0 );

		}`

};

export { PeriscopeShader };

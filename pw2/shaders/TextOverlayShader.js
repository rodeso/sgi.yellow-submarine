/**
 * Text Overlay Shader
 * Simple shader to overlay text on top of the scene
 */

const TextOverlayShader = {

	name: 'TextOverlayShader',

	uniforms: {

		'tDiffuse': { value: null },
		'tText': { value: null },
		'textIntensity': { value: 1.0 },
		'textPosition': { value: [0.05, 0.65] }, // x, y position (0-1 range)
		'textScale': { value: [0.4, 0.15] } // width, height (0-1 range)

	},

	vertexShader: /* glsl */`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,

	fragmentShader: /* glsl */`

		uniform sampler2D tDiffuse;
		uniform sampler2D tText;
		uniform float textIntensity;
		uniform vec2 textPosition;
		uniform vec2 textScale;

		varying vec2 vUv;

		void main() {

			// Get base color from previous pass
			vec4 color = texture2D( tDiffuse, vUv );

			// Calculate if we're in the text area
			vec2 textUV = (vUv - textPosition) / textScale;
			
			if (textUV.x >= 0.0 && textUV.x <= 1.0 && textUV.y >= 0.0 && textUV.y <= 1.0) {
				vec4 textSample = texture2D( tText, textUV );
				// Blend text over the scene
				color.rgb = mix( color.rgb, textSample.rgb, textSample.a * textIntensity );
			}

			gl_FragColor = color;

		}`

};

export { TextOverlayShader };

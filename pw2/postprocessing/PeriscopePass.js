import {
	ShaderMaterial,
	UniformsUtils,
	Vector2,
	Vector3
} from 'three';
import { Pass, FullScreenQuad } from '../../lib/jsm/postprocessing/Pass.js';
import { PeriscopeShader } from '../shaders/PeriscopeShader.js';

/**
 * Periscope HUD post-process pass
 */

class PeriscopePass extends Pass {

	constructor( scratchesTexture, crosshairTexture, params = {} ) {

		super();

		const shader = PeriscopeShader;
		const uniforms = UniformsUtils.clone( shader.uniforms );

		// Set textures
		uniforms[ 'tScratches' ].value = scratchesTexture;
		uniforms[ 'tCrosshair' ].value = crosshairTexture;

		// Set parameters with defaults
		uniforms[ 'tintColor' ].value = params.tintColor || new Vector3( 1.3, 1.7, 0 ); // greenish-yellow
		uniforms[ 'tintStrength' ].value = params.tintStrength !== undefined ? params.tintStrength : 0.7;
		uniforms[ 'vignetteSize' ].value = params.vignetteSize !== undefined ? params.vignetteSize : 0.8;
		uniforms[ 'vignetteSoftness' ].value = params.vignetteSoftness !== undefined ? params.vignetteSoftness : 0.1;
		uniforms[ 'scratchesIntensity' ].value = params.scratchesIntensity !== undefined ? params.scratchesIntensity : 0.5;
		uniforms[ 'crosshairIntensity' ].value = params.crosshairIntensity !== undefined ? params.crosshairIntensity : 0.8;
		uniforms[ 'aspectRatio' ].value = 1.0; // Will be updated in render based on actual viewport

		this.material = new ShaderMaterial( {
			uniforms: uniforms,
			vertexShader: shader.vertexShader,
			fragmentShader: shader.fragmentShader
		} );

		this.uniforms = uniforms;
		this.fsQuad = new FullScreenQuad( this.material );

	}

	render( renderer, writeBuffer, readBuffer/*, deltaTime, maskActive*/ ) {

		this.uniforms[ 'tDiffuse' ].value = readBuffer.texture;
		
		// Update aspect ratio to ensure circular vignette
		const size = renderer.getSize( new Vector2() );
		this.uniforms[ 'aspectRatio' ].value = size.x / size.y;

		if ( this.renderToScreen ) {

			renderer.setRenderTarget( null );
			this.fsQuad.render( renderer );

		} else {

			renderer.setRenderTarget( writeBuffer );
			if ( this.clear ) renderer.clear();
			this.fsQuad.render( renderer );

		}

	}

	dispose() {

		this.material.dispose();
		this.fsQuad.dispose();

	}

}

export { PeriscopePass };

import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { TextOverlayShader } from '../shaders/TextOverlayShader.js';
import { ShaderMaterial } from 'three';

/**
 * Text Overlay Pass
 * Renders text texture on top of the scene
 */
class TextOverlayPass extends Pass {

	constructor( textTexture, params = {} ) {

		super();

		this.textTexture = textTexture;

		const shader = TextOverlayShader;

		this.uniforms = {
			tDiffuse: { value: null },
			tText: { value: textTexture },
			textIntensity: { value: params.textIntensity !== undefined ? params.textIntensity : 1.0 },
			textPosition: { value: params.textPosition || [0.05, 0.65] },
			textScale: { value: params.textScale || [0.4, 0.15] }
		};

		this.material = new ShaderMaterial( {
			uniforms: this.uniforms,
			vertexShader: shader.vertexShader,
			fragmentShader: shader.fragmentShader
		} );

		this.fsQuad = new FullScreenQuad( this.material );

	}

	render( renderer, writeBuffer, readBuffer /*, deltaTime, maskActive */ ) {

		this.uniforms[ 'tDiffuse' ].value = readBuffer.texture;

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

export { TextOverlayPass };

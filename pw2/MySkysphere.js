import * as THREE from 'three';

export class MySkysphere extends THREE.Group {
    constructor(opts = {}) {
        super();
        this.name = 'MySkysphere';

        const radius = opts.radius !== undefined ? opts.radius : 80;
        const widthSegs = opts.widthSegs || 32;
        const heightSegs = opts.heightSegs || 16;
        const texUrl = opts.textureUrl || 'textures/skysphere.jpg';

        const geom = new THREE.SphereGeometry(radius, widthSegs, heightSegs);

        // Use a basic material so the skysphere is not affected by scene lights.
        const mat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            side: THREE.BackSide
        });

        this.sphere = new THREE.Mesh(geom, mat);
        this.sphere.name = 'SkysphereMesh';
        this.add(this.sphere);

        // Load texture (graceful if file doesn't exist)
        this._loader = new THREE.TextureLoader();
        this._loader.setCrossOrigin('');
        this._loader.load(
            texUrl,
            (tex) => {
                try {
                    // assume the image is authored in sRGB color space
                    if (tex && tex.encoding !== undefined) tex.encoding = THREE.sRGBEncoding;
                    tex.wrapS = THREE.RepeatWrapping;
                    tex.wrapT = THREE.ClampToEdgeWrapping;
                    this.sphere.material.map = tex;
                    this.sphere.material.needsUpdate = true;
                } catch (e) {
                    console.warn('Failed to apply skysphere texture:', e);
                }
            },
            undefined,
            (err) => {
                // Texture failed to load; leave a simple colored skysphere.
                console.warn('Skysphere texture failed to load:', texUrl, err);
            }
        );
    }

    setVisible(v) {
        this.visible = !!v;
    }

    dispose() {
        if (this.sphere) {
            if (this.sphere.geometry) this.sphere.geometry.dispose();
            if (this.sphere.material) {
                if (this.sphere.material.map) this.sphere.material.map.dispose();
                this.sphere.material.dispose();
            }
        }
    }
}

export default MySkysphere;

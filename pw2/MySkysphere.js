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

        // Load texture once and share across instances to avoid duplicate GPU textures
        if (!MySkysphere._sharedTexture) {
            try {
                const tl = new THREE.TextureLoader();
                MySkysphere._sharedTexture = tl.load(texUrl, (tex) => {
                    if (tex && tex.encoding !== undefined) tex.encoding = THREE.sRGBEncoding;
                    tex.wrapS = THREE.RepeatWrapping;
                    tex.wrapT = THREE.ClampToEdgeWrapping;
                }, undefined, (err) => {
                    console.warn('Skysphere texture failed to load:', texUrl, err);
                    MySkysphere._sharedTexture = null;
                });
            } catch (e) {
                console.warn('Failed to load skysphere texture:', e);
                MySkysphere._sharedTexture = null;
            }
        }
        if (MySkysphere._sharedTexture) {
            this.sphere.material.map = MySkysphere._sharedTexture;
            this.sphere.material.needsUpdate = true;
        }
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

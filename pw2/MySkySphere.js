import * as THREE from 'three';

export default class MySkySphere extends THREE.Object3D {
    /**
     * options: { textureURL, radius, segments, followCamera }
     */
    constructor(options = {}) {
        super();
        const url = options.textureURL || 'textures/skysphere.png';
        const radius = options.radius || 500;
        const segments = options.segments || 32;
        this.followCamera = options.followCamera !== undefined ? options.followCamera : true;

        this._loader = new THREE.TextureLoader();
        this.texture = this._loader.load(url, (tex) => {
            try { tex.colorSpace = THREE.SRGBColorSpace; } catch (e) {}
            if (this.skyMesh && this.skyMesh.material) {
                this.skyMesh.material.map = tex;
                this.skyMesh.material.needsUpdate = true;
            }
        });

        const geo = new THREE.SphereGeometry(radius, segments, segments);
        const mat = new THREE.MeshBasicMaterial({ map: this.texture, side: THREE.BackSide, depthWrite: false, fog: false });
        this.skyMesh = new THREE.Mesh(geo, mat);
        this.skyMesh.name = 'SkySphere';
        this.skyMesh.renderOrder = -1;
        this.add(this.skyMesh);
    }

    update(camera) {
        // Keep the skysphere centered on the camera so it appears infinitely far away
        if (this.followCamera && camera) {
            this.position.copy(camera.position);
        }
    }

    dispose() {
        if (this.skyMesh) {
            if (this.skyMesh.geometry) this.skyMesh.geometry.dispose();
            if (this.skyMesh.material) {
                if (this.skyMesh.material.map) this.skyMesh.material.map.dispose();
                this.skyMesh.material.dispose();
            }
        }
    }
}

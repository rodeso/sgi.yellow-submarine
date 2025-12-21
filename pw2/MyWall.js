import * as THREE from 'three';

export default class MyWall extends THREE.Object3D {
    /**
     * options: { width, height, thickness, color }
     */
    constructor(options = {}) {
        super();
        const width = options.width !== undefined ? options.width : 20;
        const height = options.height !== undefined ? options.height : 6;
        const thickness = options.thickness !== undefined ? options.thickness : 0.2;
        const color = options.color !== undefined ? options.color : 0x8f7a55;

        const geo = new THREE.BoxGeometry(width, height, thickness);
        const mat = new THREE.MeshStandardMaterial({ color: color, roughness: 0.8, metalness: 0.0, side: THREE.DoubleSide });
        this.mesh = new THREE.Mesh(geo, mat);
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;
        this.add(this.mesh);
    }

    setPosition(x, y, z) {
        this.position.set(x, y, z);
    }

    setRotation(rx, ry, rz) {
        this.rotation.set(rx || 0, ry || 0, rz || 0);
    }

    dispose() {
        if (this.mesh) {
            if (this.mesh.geometry) this.mesh.geometry.dispose();
            if (this.mesh.material) this.mesh.material.dispose();
        }
    }
}

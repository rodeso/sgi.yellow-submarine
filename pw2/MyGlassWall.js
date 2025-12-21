import * as THREE from 'three';

export default class MyGlassWall extends THREE.Object3D {
    /**
     * options: { width, height, thickness, color, opacity }
     */
    constructor(options = {}) {
        super();
        const width = options.width !== undefined ? options.width : 20;
        const height = options.height !== undefined ? options.height : 6;
        const thickness = options.thickness !== undefined ? options.thickness : 0.05;
        const color = options.color !== undefined ? options.color : 0x88ccee;
        const opacity = options.opacity !== undefined ? options.opacity : 0.25;

        const geo = new THREE.BoxGeometry(width, height, thickness);
        // Use a cheaper standard material for glass to avoid heavy Physical shaders.
        // Physical materials with transmission are expensive; MeshStandardMaterial is much cheaper.
        const mat = new THREE.MeshStandardMaterial({
            color: color,
            transparent: true,
            opacity: opacity,
            roughness: 0.15,
            metalness: 0.0,
            side: THREE.DoubleSide,
            // Do not write depth so the glass doesn't create sorting artifacts but keep depthTest
            depthWrite: false
        });

        this.mesh = new THREE.Mesh(geo, mat);
        // glass should not cast shadows and receiving shadows on a transparent surface is expensive
        this.mesh.castShadow = false;
        this.mesh.receiveShadow = false;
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
            if (this.mesh.material) {
                if (this.mesh.material.map) this.mesh.material.map.dispose();
                this.mesh.material.dispose();
            }
        }
    }
}

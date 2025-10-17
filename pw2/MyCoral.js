import * as THREE from 'three';

/**
 * MyCoral: a coral object implemented as an Object3D
 */
class MyCoral extends THREE.Object3D {
    /**
     * @param {object} options: height, radius, colour, detail, coralTexture
     */
    constructor(options = {}) {
        super();
        this.type = 'Group';
        const height = options.height || 1;
        const radius = options.radius || 0.1;
        const colour = options.colour || 0xffffff;
        const detail = options.detail || 2;
        const coralTexture = options.coralTexture || null;
        const basePos = options.basePos || new THREE.Vector3(0, 0, 0);

        // Coral geometry
        const coralGeom = new THREE.CylinderGeometry(radius, radius, height);
        let coralMat;
        if (coralTexture) {
            coralMat = new THREE.MeshStandardMaterial({ map: coralTexture });
        } else {
            coralMat = new THREE.MeshStandardMaterial({ color: colour });
        }
        const coralMesh = new THREE.Mesh(coralGeom, coralMat);
        this.position.set(basePos.x, basePos.y, basePos.z);
        this.add(coralMesh);
    }
}

export { MyCoral };
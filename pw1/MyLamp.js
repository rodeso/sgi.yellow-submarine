import * as THREE from 'three';

/**
 * MyLamp: a small table lamp implemented as a compound Object3D
 */
class MyLamp extends THREE.Object3D {
    /**
     * @param {object} options: baseRadius, baseHeight, stemRadius, stemHeight, shadeRadius, color, lampTexture
     */
    constructor(options = {}) {
        super();
        this.type = 'Group';
        const baseRadius = options.baseRadius || 0.10;
        const baseHeight = options.baseHeight || 0.25; // base taller than stem
        const stemRadius = options.stemRadius || 0.03;
        const stemHeight = options.stemHeight || 0.2;
        const shadeRadius = options.shadeRadius || 0.2;
        const baseColor = options.baseColor || 0x000022;
        const shadeColor = options.shadeColor || 0xffdd88;
        const lampTexture = options.lampTexture || null;

        // Base
        const baseGeom = new THREE.CylinderGeometry(baseRadius, baseRadius, baseHeight, 16);
        let baseMat;
        if (lampTexture) {
            lampTexture.wrapS = THREE.RepeatWrapping;
            lampTexture.wrapT = THREE.RepeatWrapping;
            lampTexture.repeat.set(1, 1); // Adjust tiling as needed
            baseMat = new THREE.MeshPhongMaterial({ 
                color: 0xffffff, 
                shininess: 80,           
                specular: 0xffffff,
                map: lampTexture
            });
        } else {
            baseMat = new THREE.MeshPhongMaterial({ 
                color: baseColor, 
                shininess: 20,           
                specular: 0x0000dd       
            });
        }
        const baseMesh = new THREE.Mesh(baseGeom, baseMat);
        baseMesh.position.y = baseHeight / 2;
        this.add(baseMesh);

        // Stem
        const stemGeom = new THREE.CylinderGeometry(stemRadius, stemRadius, stemHeight, 12);
        const stemMat = baseMat;
        const stemMesh = new THREE.Mesh(stemGeom, stemMat);
        // position stem so its bottom sits exactly on the top of the base
        stemMesh.position.y = baseHeight + (stemHeight / 2);
        this.add(stemMesh);

        // Shade
        const shadeGeom = new THREE.CylinderGeometry(shadeRadius, shadeRadius, shadeRadius * 1.2, 16);
        const shadeMat = new THREE.MeshPhongMaterial({ 
            color: shadeColor,
            emissive: shadeColor,
            emissiveIntensity: 0.5,  // Initial emissive intensity (will be controlled by GUI)
            shininess: 100,
            transparent: true,
            opacity: 0.95,  // Almost opaque but allows light to shine through
            side: THREE.DoubleSide
        });
        const shadeMesh = new THREE.Mesh(shadeGeom, shadeMat);
        // position shade so its bottom touches top of stem (small overlap to avoid z-fighting)
        shadeMesh.position.y = baseHeight + stemHeight + shadeRadius - 0.15;
        this.add(shadeMesh);

    }
}

MyLamp.prototype.isGroup = true;

export { MyLamp };
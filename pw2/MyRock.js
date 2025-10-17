import * as THREE from 'three';

/**
 * MyRock: a rock object implemented as an Object3D
 */
class MyRock extends THREE.Object3D {
    /**
     * @param {object} options: radius, detail, rockTexture
     */
    constructor(options = {}) {
        super();
        this.type = 'Group';
        const radius = options.radius || 1;
        const detail = options.detail || 2;
        const rockTexture = options.rockTexture || null;

        // Rock geometry
        const rockGeom = new THREE.IcosahedronGeometry(radius, detail);
        let rockMat;
        if (rockTexture) {
            rockTexture.wrapS = THREE.RepeatWrapping;
            rockTexture.wrapT = THREE.RepeatWrapping;
            rockTexture.repeat.set(1, 1); // Adjust tiling as needed
            rockMat = new THREE.MeshPhongMaterial({ 
                color: 0xffffff, 
                shininess: 60,           
                specular: 0x888888,
                map: rockTexture
            });
        }   else {
            rockMat = new THREE.MeshPhongMaterial({ 
                color: 0x888888, 
                shininess: 30,           
                specular: 0x444444
            });
        }

        const rockMesh = new THREE.Mesh(rockGeom, rockMat);
        this.add(rockMesh);
    }
}

export { MyRock };
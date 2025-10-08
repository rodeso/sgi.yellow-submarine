import * as THREE from 'three';

/**
 * Simple table implemented as a compound Object3D.
 * Top is a box (parallelepiped) and legs are cylinders.
 */
class MyTable extends THREE.Object3D {

    /**
     * @param {object} options width, depth, height, legRadius, legHeight, color
     */
    constructor(options = {}) {
        super();
        this.type = 'Group';
        const width = options.width || 4;
        const depth = options.depth || 2.2;
        const thickness = options.thickness || 0.15;
        const legRadius = options.legRadius || 0.08;
        const legHeight = (options.legHeight || 1) - thickness/2;
        const color = options.color || 0x8B5A2B; // brown

        // Load wood texture
        const textureLoader = new THREE.TextureLoader();
        const woodTexture = textureLoader.load('./textures/wood.png');
        
        // Configure wood texture (optional - adjust as needed)
        woodTexture.wrapS = THREE.RepeatWrapping;
        woodTexture.wrapT = THREE.RepeatWrapping;
        // You can adjust these repeat values to make the wood grain look right
        woodTexture.repeat.set(6, 4); // repeat 6x horizontally, 4x vertically

        // Table top
        const topGeom = new THREE.BoxGeometry(width, thickness, depth);
        const topMat = new THREE.MeshPhongMaterial({ 
            color: color, 
            specular: 0x222222, 
            shininess: 30,
            map: woodTexture  // Add the wood texture
        });
        const topMesh = new THREE.Mesh(topGeom, topMat);
        // position top so its top surface is at y = legHeight + thickness
        topMesh.position.y = legHeight + thickness/2;
        this.add(topMesh);

        // Legs: four cylinders located near the corners under the top
        const legGeom = new THREE.CylinderGeometry(legRadius, legRadius, legHeight, 16);
        const legMat = new THREE.MeshPhongMaterial({ color: 0x333333, specular: 0xFFFFFF, shininess: 200 });

        const xOffset = (width/2) - legRadius - 0.05;
        const zOffset = (depth/2) - legRadius - 0.05;

        const legPositions = [
            [ xOffset, legHeight/2,  zOffset ],
            [ xOffset, legHeight/2, -zOffset ],
            [-xOffset, legHeight/2,  zOffset ],
            [-xOffset, legHeight/2, -zOffset ]
        ];

        legPositions.forEach(pos => {
            const leg = new THREE.Mesh(legGeom, legMat);
            leg.position.set(pos[0], pos[1], pos[2]);
            this.add(leg);
        });
    }
}

MyTable.prototype.isGroup = true;

export { MyTable };

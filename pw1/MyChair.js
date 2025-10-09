import * as THREE from 'three';

/**
 * Simple chair implemented as a compound Object3D
 * composed of a seat (box), four legs (cylinders) and a backrest (box).
 */
class MyChair extends THREE.Object3D {
    /**
     * options: width, depth, seatHeight, seatThickness, legRadius, backrestHeight, color, seatTexture
     */
    constructor(options = {}) {
        super();
        this.type = 'Group';
        const width = options.width || 0.6;
        const depth = options.depth || 0.6;
        const seatHeight = options.seatHeight || 0.45; // top of seat
        const seatThickness = options.seatThickness || 0.04;
        const legRadius = options.legRadius || 0.03;
        const backrestHeight = options.backrestHeight || 0.45;
        const color = options.color || 0x663300;
        const seatTexture = options.seatTexture || null;

        // Seat material with texture
        const seatMat = new THREE.MeshPhongMaterial({ 
            color: color,
            map: seatTexture
        });
        
        // Seat
        const seatGeom = new THREE.BoxGeometry(width, seatThickness, depth);
        const seatMesh = new THREE.Mesh(seatGeom, seatMat);
        // seat center Y
        seatMesh.position.y = seatHeight + seatThickness / 2;
        this.add(seatMesh);

        // Legs
        const legHeight = seatHeight; // from floor to bottom of seat
        const legGeom = new THREE.CylinderGeometry(legRadius, legRadius, legHeight, 12);
        const legMat = new THREE.MeshPhongMaterial({ color: 0x222222, specular: 0xffffff, shininess: 10 });

        const xOffset = (width / 2) - legRadius - 0.02;
        const zOffset = (depth / 2) - legRadius - 0.02;
        const legPositions = [
            [ xOffset, legHeight / 2,  zOffset ],
            [ xOffset, legHeight / 2, -zOffset ],
            [-xOffset, legHeight / 2,  zOffset ],
            [-xOffset, legHeight / 2, -zOffset ]
        ];
        legPositions.forEach(pos => {
            const leg = new THREE.Mesh(legGeom, legMat);
            leg.position.set(pos[0], pos[1], pos[2]);
            this.add(leg);
        });

        // Backrest
        const backGeom = new THREE.BoxGeometry(width, backrestHeight, 0.05);
        const backMat = seatMat;
        const backMesh = new THREE.Mesh(backGeom, backMat);
        // place backrest at the back edge of the seat
        backMesh.position.y = seatHeight + seatThickness / 2 + backrestHeight / 2;
        backMesh.position.z = - (depth / 2) + 0.01; // slight inset
        this.add(backMesh);
    }
}

MyChair.prototype.isGroup = true;

export { MyChair };

import * as THREE from 'three';

/**
 * Flower pot implemented as a compound Object3D with pot and a single flower.
 */
class MyFlowerPot extends THREE.Object3D {

    /**
     * @param {object} options potRadius, potHeight, potColor, flowerColor, stemColor
     */
    constructor(options = {}) {
        super();
        this.type = 'Group';
        const potRadius = options.potRadius || 0.15;
        const potHeight = options.potHeight || 0.25;
        const potColor = options.potColor || 0x8B4513; // Brown terracotta
        const flowerColor = options.flowerColor || 0xFF1493; // Deep pink
        const stemColor = options.stemColor || 0x228B22; // Forest green
        const leafColor = options.leafColor || 0x32CD32; // Lime green

        // Pot material
        const potMaterial = new THREE.MeshPhongMaterial({ 
            color: potColor,
            shininess: 20 
        });

        // Create pot using a cylinder that's wider at the top
        const potTopRadius = potRadius;
        const potBottomRadius = potRadius * 0.7;
        const potGeom = new THREE.CylinderGeometry(potTopRadius, potBottomRadius, potHeight, 32);
        const pot = new THREE.Mesh(potGeom, potMaterial);
        pot.position.y = potHeight / 2;
        this.add(pot);

        // Pot rim (decorative ring at the top)
        const rimGeom = new THREE.TorusGeometry(potTopRadius, 0.015, 16, 32);
        const rimMaterial = new THREE.MeshPhongMaterial({ color: 0x654321, shininess: 30 });
        const rim = new THREE.Mesh(rimGeom, rimMaterial);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = potHeight;
        this.add(rim);

        // Soil (dark brown disc at the top)
        const soilGeom = new THREE.CircleGeometry(potTopRadius * 0.9, 32);
        const soilMaterial = new THREE.MeshPhongMaterial({ color: 0x3E2723, side: THREE.DoubleSide });
        const soil = new THREE.Mesh(soilGeom, soilMaterial);
        soil.rotation.x = -Math.PI / 2;
        soil.position.y = potHeight;
        this.add(soil);

        // Stem material
        const stemMaterial = new THREE.MeshPhongMaterial({ 
            color: stemColor,
            shininess: 20 
        });

        // Leaf material
        const leafMaterial = new THREE.MeshPhongMaterial({
            color: leafColor,
            shininess: 25,
            side: THREE.DoubleSide
        });

        // Create a single beautiful flower
        const flowerPos = { x: 0, z: 0, height: 0.45, color: 0xFF1493 }; // Deep pink, taller

        // Stem (thin cylinder)
        const stemGeom = new THREE.CylinderGeometry(0.008, 0.015, flowerPos.height, 12);
        const stem = new THREE.Mesh(stemGeom, stemMaterial);
        stem.position.set(flowerPos.x, potHeight + flowerPos.height / 2, flowerPos.z);
        this.add(stem);

        // Flower center (yellow sphere)
        const centerGeom = new THREE.SphereGeometry(0.035, 20, 20);
        const centerMaterial = new THREE.MeshPhongMaterial({ 
            color: 0xFFD700, // Gold center
            shininess: 70,
            emissive: 0xFFAA00,
            emissiveIntensity: 0.3
        });
        const flowerCenter = new THREE.Mesh(centerGeom, centerMaterial);
        flowerCenter.position.set(flowerPos.x, potHeight + flowerPos.height, flowerPos.z);
        this.add(flowerCenter);

        // Flower petals arranged vertically (visible from the side)
        const petalMaterial = new THREE.MeshPhongMaterial({ 
            color: flowerPos.color,
            shininess: 60,
            emissive: flowerPos.color,
            emissiveIntensity: 0.15
        });
        
        // Create 6 petals arranged in a circle around the Z axis (vertical circle)
        const numPetals = 6;
        for (let i = 0; i < numPetals; i++) {
            const angle = (i / numPetals) * Math.PI * 2;
            const petalGeom = new THREE.SphereGeometry(0.045, 20, 20);
            const petal = new THREE.Mesh(petalGeom, petalMaterial);
            
            const petalDist = 0.055;
            // Position petals in a circle around Z axis (X-Y plane)
            petal.position.set(
                flowerPos.x + Math.cos(angle) * petalDist,
                potHeight + flowerPos.height + Math.sin(angle) * petalDist, // Y varies with angle
                flowerPos.z
            );
            
            // Flatten and rotate petals to face outward from Z axis
            petal.scale.set(1.2, 1, 0.3); // Flatten in Z direction
            petal.rotation.z = angle; // Rotate around Z axis to face outward
            petal.rotation.y = -Math.PI / 8; // Slight tilt forward
            
            this.add(petal);
        }

        // Add detailed leaves along the stem - close to stem
        const leafGeom = new THREE.SphereGeometry(0.05, 16, 16);
        
        // Left leaf (lower) - close to stem
        const leaf1 = new THREE.Mesh(leafGeom, leafMaterial);
        leaf1.scale.set(0.7, 1.4, 0.25); // Make it oval and flat
        leaf1.position.set(flowerPos.x - 0.03, potHeight + flowerPos.height * 0.35, flowerPos.z);
        leaf1.rotation.z = Math.PI / 6;
        leaf1.rotation.y = -Math.PI / 6;
        this.add(leaf1);

        // Right leaf (middle) - close to stem
        const leaf2 = new THREE.Mesh(leafGeom, leafMaterial);
        leaf2.scale.set(0.7, 1.4, 0.25);
        leaf2.position.set(flowerPos.x + 0.03, potHeight + flowerPos.height * 0.55, flowerPos.z);
        leaf2.rotation.z = -Math.PI / 6;
        leaf2.rotation.y = Math.PI / 6;
        this.add(leaf2);

        // Back leaf (upper) - close to stem
        const leaf3 = new THREE.Mesh(leafGeom, leafMaterial);
        leaf3.scale.set(0.6, 1.2, 0.25);
        leaf3.position.set(flowerPos.x, potHeight + flowerPos.height * 0.70, flowerPos.z - 0.03);
        leaf3.rotation.x = Math.PI / 6;
        leaf3.rotation.z = Math.PI / 12;
        this.add(leaf3);

        // Small bud leaves near the base - very close to stem
        const smallLeafGeom = new THREE.SphereGeometry(0.03, 12, 12);
        for (let i = 0; i < 3; i++) {
            const angle = (i / 3) * Math.PI * 2;
            const smallLeaf = new THREE.Mesh(smallLeafGeom, leafMaterial);
            smallLeaf.scale.set(0.5, 1.0, 0.2);
            smallLeaf.position.set(
                flowerPos.x + Math.cos(angle) * 0.025, // Very close to stem
                potHeight + 0.05,
                flowerPos.z + Math.sin(angle) * 0.025
            );
            smallLeaf.rotation.z = Math.PI / 6;
            smallLeaf.rotation.y = angle;
            this.add(smallLeaf);
        }
    }
}

MyFlowerPot.prototype.isGroup = true;

export { MyFlowerPot };

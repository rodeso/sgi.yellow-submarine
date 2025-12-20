import * as THREE from 'three';
import { MeshBVH } from '../lib/three-mesh-bvh/index.module.js';

export class MyWall extends THREE.Mesh {
    /**
     * @param {number} size - The width/depth of the aquarium
     * @param {number} height - The height of the aquarium
     */
    constructor(size = 20, height = 12) {
        // 1. Create the box geometry
        const geometry = new THREE.BoxGeometry(size, height, size);

        // 2. Remove the TOP face (Positive Y)
        // BoxGeometry faces are generated in order: +x, -x, +y, -y, +z, -z
        // Each face has 2 triangles (6 indices). The Top face is the 3rd face (indices 12-17).
        const indexAttribute = geometry.getIndex();
        if (indexAttribute) {
            const indices = indexAttribute.array;
            const newIndices = [];
            
            // Loop through faces (groups of 6 indices)
            for (let i = 0; i < indices.length; i += 6) {
                // If this is the 3rd face (indices 12-17), skip it.
                // i == 12 corresponds to the start of the +Y (Top) face.
                if (i === 12) continue;

                // Otherwise, keep the indices
                for (let j = 0; j < 6; j++) {
                    newIndices.push(indices[i + j]);
                }
            }
            // Update geometry with new index list (top removed)
            geometry.setIndex(newIndices);
        }

        // 3. Invert geometry so normals point INWARD 
        // This is crucial for physics (objects kept inside)
        geometry.scale(-1, 1, 1);

        // 4. Create a noticeable glass material
        const material = new THREE.MeshPhysicalMaterial({
            color: 0x00aaff,         // Cyan-Blue glass
            emissive: 0x001133,      // Slight glow to be visible in dark water
            emissiveIntensity: 0.1,
            metalness: 0.2,          // Slight metallic sheen for reflections
            roughness: 0.1,          // Smooth but not perfect (catches light)
            transmission: 0.6,       // Glass-like transparency
            thickness: 1.5,          // Refraction volume
            ior: 1.5,                
            transparent: true,
            opacity: 0.3,            // Base visibility even without reflections
            side: THREE.DoubleSide   // Renders both inside and outside faces
        });

        super(geometry, material);
        
        this.name = "AquariumWall";
        this.position.y = height / 2 - 0.5;

        // 5. Add Visual Frame (White borders)
        // This helps define the volume clearly from the inside
        const edgesGeometry = new THREE.EdgesGeometry(geometry);
        const edgesMaterial = new THREE.LineBasicMaterial({ 
            color: 0xffffff, 
            transparent: true, 
            opacity: 0.25 
        });
        const edges = new THREE.LineSegments(edgesGeometry, edgesMaterial);
        this.add(edges);

        // 6. Generate BVH for collision (Top is open, so no collision there)
        try {
            this.geometry.boundsTree = new MeshBVH(this.geometry, { maxLeafTris: 30 });
        } catch (e) {
            console.warn("MyWall: Failed to generate BVH", e);
        }
    }
}
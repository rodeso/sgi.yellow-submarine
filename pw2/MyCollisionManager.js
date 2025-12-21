import * as THREE from 'three';
import { MeshBVH, MeshBVHHelper } from '../lib/three-mesh-bvh/index.module.js';

export class MyCollisionManager {
    constructor(app, options = {}) {
        this.app = app;
        this.bvhOptions = options.bvhOptions || { maxLeafTris: 15 };
        this.getBVHOptionsForMesh = options.getBVHOptionsForMesh || (() => this.bvhOptions);
        
        this._obstacles = [];
        this._bvhHelpers = new Map();
        this.showBVHHelper = false;

        // Reusable variables to avoid Garbage Collection in the update loop
        this.tempSphere = new THREE.Sphere();
        this.tempVec = new THREE.Vector3();
        this.deltaVec = new THREE.Vector3();
        this.inverseMatrix = new THREE.Matrix4();
        this.colliderMatrix = new THREE.Matrix4();
    }

    /**
     * Resolves collisions for a kinematic object (Submarine) against a list of static meshes.
     * Unlike the falling spheres example, this modifies the object position directly to 
     * push it out of geometry, rather than using physics forces.
     * * @param {THREE.Object3D} object - The moving object (Submarine)
     * @param {number} radius - The radius of the object's collision sphere
     * @param {Array<THREE.Mesh>} meshes - List of candidate meshes to check against
     */
    resolveCollisions(object, radius, meshes) {
        if (!object || !meshes || meshes.length === 0) return;

        // 1. Setup the world-space sphere for the object
        // We assume the object's origin is roughly its center. 
        // If not, offset this.tempVec accordingly.
        object.getWorldPosition(this.tempVec);
        
        // Define the sphere in World Space
        const worldSphere = { center: this.tempVec.clone(), radius: radius };

        let collisionOccurred = false;

        // 2. Iterate over all candidate meshes
        for (const mesh of meshes) {
            if (!mesh.geometry || !mesh.geometry.boundsTree) continue;

            // Transform the World Space sphere into the Mesh's Local Space
            this.inverseMatrix.copy(mesh.matrixWorld).invert();
            this.tempSphere.copy(worldSphere).applyMatrix4(this.inverseMatrix);

            // Adjust radius for scale (approximate by taking max scale component)
            // This ensures the sphere isn't too small inside a scaled-up mesh
            const scale = mesh.scale; 
            const maxScale = Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z));
            // In local space, the sphere needs to be larger if the mesh is scaled up, 
            // but we usually want to check: "Does local geometry hit local sphere?"
            // To be accurate: WorldRadius / MaxScale = LocalRadius
            if (maxScale !== 0) {
                this.tempSphere.radius = radius / maxScale;
            }

            // 3. Perform the BVH Shapecast (The core logic from the example)
            mesh.geometry.boundsTree.shapecast({

                intersectsBounds: box => {
                    return box.intersectsSphere(this.tempSphere);
                },

                intersectsTriangle: tri => {
                    // get delta between closest point on triangle and center
                    tri.closestPointToPoint(this.tempSphere.center, this.deltaVec);
                    this.deltaVec.sub(this.tempSphere.center);
                    
                    const distance = this.deltaVec.length();
                    
                    if (distance < this.tempSphere.radius) {
                        // Collision detected!
                        
                        // Calculate how deep we are inside (penetration depth)
                        const penetration = this.tempSphere.radius - distance;
                        
                        // Normalize deltaVec to get the direction OUT of the wall
                        this.deltaVec.normalize();

                        // Move the LOCAL sphere out
                        this.tempSphere.center.addScaledVector(this.deltaVec, -penetration);

                        // 4. Transform the correction back to World Space and apply to object
                        // We need to calculate the push vector in world space.
                        // Vector transformation: Direction * Scale -> Rotate.
                        // Easier approach: Transform the new center back to world, diff against old world center.
                        
                        const correctedWorldPos = this.tempSphere.center.clone().applyMatrix4(mesh.matrixWorld);
                        
                        // The difference is the "Push" vector
                        const pushVector = correctedWorldPos.sub(worldSphere.center);
                        
                        // Apply to the actual object
                        object.position.add(pushVector);
                        
                        // Update our "current world center" reference so subsequent meshes
                        // check against the new, pushed position
                        worldSphere.center.add(pushVector);

                        collisionOccurred = true;

                        // Optional: Kill velocity in direction of normal to prevent sticking
                        // (Simple projection if object has velocity properties)
                        if (object.velocity) {
                            // Re-calculate world normal
                            const worldNormal = this.deltaVec.clone().transformDirection(mesh.matrixWorld).normalize().negate();
                            const vel = object.velocity; // assuming Vector3
                            const dot = vel.dot(worldNormal);
                            if (dot < 0) {
                                // Remove velocity component into the wall
                                vel.addScaledVector(worldNormal, -dot);
                            }
                        }
                    }
                },

                boundsTraverseOrder: box => {
                    return box.distanceToPoint(this.tempSphere.center) - this.tempSphere.radius;
                }

            });
        }

        // If we collided, we might want to update the object's matrix immediately 
        // so visuals match logic for the rest of the frame
        if (collisionOccurred) {
            object.updateMatrixWorld();
        }
    }

    updateObstacles() {
        for (const o of this._obstacles) {
            if (!o.obj) continue;
            o.obj.getWorldPosition(o.center);
            const scale = new THREE.Vector3();
            o.obj.getWorldScale(scale);
            const maxScale = Math.max(scale.x, scale.y, scale.z);
            if (o.obj.geometry && o.obj.geometry.boundingSphere) {
                o.radius = o.obj.geometry.boundingSphere.radius * maxScale;
            }
        }
    }

    getObstaclesNear(point, distance) {
        const res = [];
        for (const o of this._obstacles) {
            const d = o.center.distanceTo(point);
            if (d <= (o.radius + distance)) res.push(o);
        }
        return res;
    }

    // --- BVH Helpers ---

    buildAllBVHHelpers(forceRebuild = false) {
        if (!this.app || !this.app.scene) return;
        const scene = this.app.scene;
        scene.traverse((obj) => {
            if (!obj.isMesh) return;
            const geom = obj.geometry;
            if (!geom) return;
            try {
                if (forceRebuild || !geom.boundsTree) {
                    const opts = this.getBVHOptionsForMesh(obj) || this.bvhOptions;
                    geom.boundsTree = new MeshBVH(geom, opts);
                }
            } catch (e) {
                return;
            }
            if (!this._bvhHelpers.has(obj.uuid)) {
                try {
                    const helper = new MeshBVHHelper(obj, 7);
                    helper.visible = this.showBVHHelper;
                    this._bvhHelpers.set(obj.uuid, { mesh: obj, helper: helper });
                    scene.add(helper);
                } catch (e) {}
            }
        });
    }

    toggleAllBVHHelpers(visible) {
        this.showBVHHelper = visible;
        if (visible) this.buildAllBVHHelpers();
        for (const entry of this._bvhHelpers.values()) {
            if (entry && entry.helper) entry.helper.visible = visible;
        }
    }
}
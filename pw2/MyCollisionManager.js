import * as THREE from 'three';
import { MeshBVH, MeshBVHHelper } from '../lib/three-mesh-bvh/index.module.js';

export class MyCollisionManager {
    constructor(app, options = {}) {
        this.app = app;
        this.bvhOptions = options.bvhOptions || { maxLeafTris: 15 };
        this.getBVHOptionsForMesh = options.getBVHOptionsForMesh || (() => this.bvhOptions);
        
        // The single merged level collider mesh
        this.levelCollider = null;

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
     * Resolves collisions for a kinematic object (Submarine) against the merged level collider.
     * @param {THREE.Object3D} object - The moving object (Submarine)
     * @param {number} radius - The radius of the object's collision sphere
     */
    resolveCollisions(object, radius) {
        if (!object || !this.levelCollider) return;

        const mesh = this.levelCollider;

        if (!mesh.geometry || !mesh.geometry.boundsTree) return;

        // 1. Setup the world-space sphere for the object
        object.getWorldPosition(this.tempVec);
        
        // Define the sphere in World Space
        const worldSphere = { center: this.tempVec.clone(), radius: radius };

        // 2. Transform the World Space sphere into the Mesh's Local Space
        // Note: For a StaticGeometryGenerator merged mesh at (0,0,0), this is usually Identity,
        // but we keep the transform logic to be robust if the collider moves.
        this.inverseMatrix.copy(mesh.matrixWorld).invert();
        this.tempSphere.copy(worldSphere).applyMatrix4(this.inverseMatrix);

        // Adjust radius for scale
        const scale = mesh.scale; 
        const maxScale = Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z));
        
        if (maxScale !== 0) {
            this.tempSphere.radius = radius / maxScale;
        }

        let collisionOccurred = false;

        // 3. Perform the BVH Shapecast on the single level collider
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
                    const correctedWorldPos = this.tempSphere.center.clone().applyMatrix4(mesh.matrixWorld);
                    
                    // The difference is the "Push" vector
                    const pushVector = correctedWorldPos.sub(worldSphere.center);
                    
                    // Apply to the actual object
                    object.position.add(pushVector);
                    
                    // Update reference so subsequent triangles check against new position
                    worldSphere.center.add(pushVector);

                    collisionOccurred = true;

                    // Optional: Kill velocity in direction of normal to prevent sticking
                    if (object.velocity) {
                        const worldNormal = this.deltaVec.clone().transformDirection(mesh.matrixWorld).normalize().negate();
                        const vel = object.velocity; 
                        const dot = vel.dot(worldNormal);
                        if (dot < 0) {
                            vel.addScaledVector(worldNormal, -dot);
                        }
                    }
                }
            },

            boundsTraverseOrder: box => {
                return box.distanceToPoint(this.tempSphere.center) - this.tempSphere.radius;
            }

        });

        if (collisionOccurred) {
            object.updateMatrixWorld();
        }
    }

    // --- Legacy / Simple Obstacles (optional for other entities) ---

    buildObstacleList(groups = {}) {
        this._obstacles.length = 0;
        const addMesh = (obj) => {
            if (!obj || !obj.isMesh) return;
            const geom = obj.geometry;
            if (!geom) return;
            if (!geom.boundingSphere) geom.computeBoundingSphere();
            const bs = geom.boundingSphere.clone();
            const scale = new THREE.Vector3();
            obj.getWorldScale(scale);
            const maxScale = Math.max(scale.x, scale.y, scale.z);
            const radius = (bs ? bs.radius : 0.5) * maxScale;
            const center = new THREE.Vector3();
            obj.getWorldPosition(center);
            this._obstacles.push({ obj, center, radius });
        };
        if (groups.coralsGroup) groups.coralsGroup.traverse(addMesh);
        if (groups.rocksGroup) groups.rocksGroup.traverse(addMesh);
        if (groups.submarine) groups.submarine.traverse(addMesh);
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
        // Also ensure the merged level collider has a helper
        if (this.levelCollider && !this._bvhHelpers.has(this.levelCollider.uuid)) {
            try {
                const helper = new MeshBVHHelper(this.levelCollider, 7);
                helper.visible = this.showBVHHelper;
                this._bvhHelpers.set(this.levelCollider.uuid, { mesh: this.levelCollider, helper: helper });
                scene.add(helper);
            } catch (e) {}
        }
    }

    toggleAllBVHHelpers(visible) {
        this.showBVHHelper = visible;
        // if (visible) this.buildAllBVHHelpers(); // Rebuild if needed
        for (const entry of this._bvhHelpers.values()) {
            if (entry && entry.helper) entry.helper.visible = visible;
        }
    }
}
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
        this.tempLine = new THREE.Line3();
        this.tempSegmentPoint = new THREE.Vector3();
        this.tempTrianglePoint = new THREE.Vector3();
        this.tempVec = new THREE.Vector3();
        this.deltaVec = new THREE.Vector3();
        this.inverseMatrix = new THREE.Matrix4();
    }

    /**
     * Resolves collisions for a kinematic object (Submarine) against the merged level collider 
     * using a Capsule shape.
     * @param {THREE.Object3D} object - The moving object (Submarine)
     * @param {number} capsuleRadius - The horizontal radius/thickness (x-radius)
     * @param {number} capsuleHeight - The vertical height (y-height)
     */
    resolveCollisions(object, capsuleRadius, capsuleHeight) {
        if (!object || !this.levelCollider) return;

        const mesh = this.levelCollider;
        if (!mesh.geometry || !mesh.geometry.boundsTree) return;

    // 1. Setup Capsule in World Space
    // The capsule segment is aligned with the object's local X axis (forward)
    // so it matches the submarine's horizontal body orientation. capsuleHeight
    // is treated as the total length along that axis.
    const halfHeight = capsuleHeight / 2;
    // get world center position
    object.getWorldPosition(this.tempVec);

    // compute object's local +X in world space
    const quat = new THREE.Quaternion();
    object.getWorldQuaternion(quat);
    const localX = new THREE.Vector3(1, 0, 0).applyQuaternion(quat).normalize();

    const worldStart = this.tempVec.clone().addScaledVector(localX, -halfHeight);
    const worldEnd = this.tempVec.clone().addScaledVector(localX, halfHeight);

        // (debug capsule visualization removed)

        // 2. Transform Capsule Segment to Mesh Local Space
        this.inverseMatrix.copy(mesh.matrixWorld).invert();
        
        const localLine = new THREE.Line3(
            worldStart.clone().applyMatrix4(this.inverseMatrix),
            worldEnd.clone().applyMatrix4(this.inverseMatrix)
        );

        // Adjust radius for scale
        const scale = new THREE.Vector3();
        mesh.getWorldScale(scale);
        const maxScale = Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z));
        const localRadius = capsuleRadius / (maxScale || 1);

        let collisionOccurred = false;

        // 3. Perform the BVH Shapecast using the Capsule
        mesh.geometry.boundsTree.shapecast({

            intersectsBounds: box => {
                // Check if the box intersects the sphere-expanded segment of the capsule
                return box.distanceToPoint(localLine.start) < localRadius || 
                       box.distanceToPoint(localLine.end) < localRadius ||
                       localLine.closestPointToPoint(box.getCenter(new THREE.Vector3()), true, new THREE.Vector3()).distanceTo(box.getCenter(new THREE.Vector3())) < localRadius + (box.getSize(new THREE.Vector3()).length() / 2);
            },

            intersectsTriangle: tri => {
                // Find the closest points between the triangle and the capsule segment
                tri.closestPointToSegment(localLine, this.tempTrianglePoint, this.tempSegmentPoint);
                
                this.deltaVec.subVectors(this.tempSegmentPoint, this.tempTrianglePoint);
                const distance = this.deltaVec.length();

                if (distance < localRadius) {
                    collisionOccurred = true;

                    // Calculate penetration depth
                    const penetration = localRadius - distance;
                    
                    // Robust Normalization:
                    // If distance is near zero (segment touching triangle exactly), use triangle normal
                    // otherwise normalize the delta vector.
                    if (distance < 1e-10) {
                        tri.getNormal(this.deltaVec);
                    } else {
                        this.deltaVec.normalize();
                    }

                    // Calculate the correction vector in local space
                    const correction = this.deltaVec.multiplyScalar(penetration);
                    
                    // Update the local line segment so subsequent triangle checks use the new position
                    // This is crucial for resolving corner collisions correctly
                    localLine.start.add(correction);
                    localLine.end.add(correction);

                    // Transform the correction (which is in mesh-local space) into world-space
                    // without applying translation (we only want rotation+scale).
                    const worldMat = mesh.matrixWorld.clone();
                    worldMat.setPosition(0, 0, 0);
                    const worldCorrection = correction.clone().applyMatrix4(worldMat);

                    // object.position is in the space of its parent. Convert the world-space
                    // correction into the parent's local space before applying to avoid teleporting
                    // when the object has a parent with its own world transform.
                    if (object.parent && object.parent.matrixWorld) {
                        const parentInv = object.parent.matrixWorld.clone().invert();
                        const localCorrection = worldCorrection.clone().applyMatrix4(parentInv);
                        object.position.add(localCorrection);
                    } else {
                        // No parent: position is world-space
                        object.position.add(worldCorrection);
                    }

                    // Handle Velocity damping/reflection to prevent sticking or bouncing.
                    // Use the world-space normal for velocity projection so the object's
                    // velocity (assumed to be in world space) is adjusted correctly.
                    if (object.velocity) {
                        const normalWorld = worldCorrection.clone().normalize();
                        const dot = object.velocity.dot(normalWorld);
                        // Only cancel velocity if we are moving towards the wall
                        if (dot < 0) {
                            object.velocity.addScaledVector(normalWorld, -dot);
                        }
                    }
                }
            }
        });

        if (collisionOccurred) {
            object.updateMatrixWorld();
        }
    }

    

    /**
     * Compute a capsule radius and total length for an object.
     * Priority: object.bodyRadius/bodyLength -> object.collisionGeometry bbox -> defaults
     * Returned length is the total end-to-end capsule length (hemispheres included).
     * Values are converted to world-space using the object's world scale.
     * @param {THREE.Object3D} obj
     * @returns {{radius:number, length:number}}
     */
    computeCapsuleForObject(obj) {
        let radius = 0.5; // fallback radius
        let length = 2.0 + 2 * radius; // fallback total end-to-end length
        try {
            if (obj) {
                if (typeof obj.bodyRadius === 'number') radius = obj.bodyRadius;
                if (typeof obj.bodyLength === 'number') {
                    length = obj.bodyLength + 2 * radius; // cylinder + two hemispheres
                } else if (obj.collisionGeometry) {
                    const geom = obj.collisionGeometry;
                    if (geom && typeof geom.computeBoundingBox === 'function') {
                        if (!geom.boundingBox) geom.computeBoundingBox();
                        const bb = geom.boundingBox;
                        const size = new THREE.Vector3();
                        size.subVectors(bb.max, bb.min);
                        // assume object's forward axis is local X
                        if (size.x > 0) length = size.x;
                        const radFromYZ = Math.max(size.y || 0, size.z || 0) * 0.5;
                        if (radFromYZ > 0) radius = radFromYZ;
                    }
                }
            }
        } catch (e) { /* fall back to defaults */ }

        // Convert to world size using max component of world scale
        try {
            const scale = new THREE.Vector3();
            if (obj && typeof obj.getWorldScale === 'function') obj.getWorldScale(scale);
            const maxScale = Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z)) || 1;
            radius *= maxScale;
            length *= maxScale;
        } catch (e) {}

        return { radius, length };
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
        
        // Ensure the merged level collider has a helper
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
        for (const entry of this._bvhHelpers.values()) {
            try {
                if (!entry || !entry.helper) continue;
                entry.helper.visible = visible;
                // Ensure helper is added/removed from the scene so visibility toggles take effect
                if (visible) {
                    if (this.app && this.app.scene && !entry.helper.parent) {
                        this.app.scene.add(entry.helper);
                    }
                } else {
                    if (entry.helper.parent) {
                        entry.helper.parent.remove(entry.helper);
                    }
                }
            } catch (e) { /* ignore individual helper errors */ }
        }
    }
}
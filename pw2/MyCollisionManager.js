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
    }

    // Build list of obstacle simple bounding spheres from provided groups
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

    // Update world positions and radii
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

    // simple sphere test
    getObstaclesNear(point, distance) {
        const res = [];
        for (const o of this._obstacles) {
            const d = o.center.distanceTo(point);
            if (d <= (o.radius + distance)) res.push(o);
        }
        return res;
    }

    // BVH collisions (copied/adapted from previous implementation)
    getBVHCollisions(point, radius, candidates = null) {
        const collisions = [];
        if (!point || radius <= 0) return collisions;

        const triA = new THREE.Vector3();
        const triB = new THREE.Vector3();
        const triC = new THREE.Vector3();
        const closest = new THREE.Vector3();

        const iterMeshes = [];
        if (Array.isArray(candidates) && candidates.length > 0) {
            for (const m of candidates) {
                if (m && m.isMesh) iterMeshes.push(m);
            }
        } else {
            for (const entry of this._bvhHelpers.values()) {
                if (!entry || !entry.mesh) continue;
                iterMeshes.push(entry.mesh);
            }
        }

        for (const mesh of iterMeshes) {
            if (mesh.visible === false) continue;
            const geom = mesh.geometry;
            if (!geom || !geom.boundsTree) continue;
            const posAttr = geom.getAttribute('position');
            const index = geom.index;
            try {
                geom.boundsTree.shapecast({
                    intersectsBounds: box => box.distanceToPoint(point) <= radius,
                    intersectsTriangle: (tri, triangleIndex) => {
                        let i0, i1, i2;
                        if (index && index.array) {
                            const ia = index.array[triangleIndex * 3 + 0];
                            const ib = index.array[triangleIndex * 3 + 1];
                            const ic = index.array[triangleIndex * 3 + 2];
                            i0 = ia; i1 = ib; i2 = ic;
                        } else {
                            i0 = triangleIndex * 3 + 0;
                            i1 = triangleIndex * 3 + 1;
                            i2 = triangleIndex * 3 + 2;
                        }
                        triA.set(posAttr.getX(i0), posAttr.getY(i0), posAttr.getZ(i0));
                        triB.set(posAttr.getX(i1), posAttr.getY(i1), posAttr.getZ(i1));
                        triC.set(posAttr.getX(i2), posAttr.getY(i2), posAttr.getZ(i2));
                        mesh.localToWorld(triA);
                        mesh.localToWorld(triB);
                        mesh.localToWorld(triC);
                        const triObj = new THREE.Triangle(triA, triB, triC);
                        triObj.closestPointToPoint(point, closest);
                        const dist = closest.distanceTo(point);
                        if (dist <= radius) {
                            const penetration = radius - dist;
                            const normal = point.clone().sub(closest);
                            if (normal.lengthSq() === 0) normal.set((Math.random() - 0.5), 0.1, (Math.random() - 0.5));
                            normal.normalize();
                            collisions.push({ mesh, triangleIndex, closest: closest.clone(), distance: dist, penetration, normal });
                        }
                    }
                });
            } catch (e) {}
        }
        return collisions;
    }

    // Build BVH for scene meshes and attach helpers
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

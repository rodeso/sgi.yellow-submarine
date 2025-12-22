import * as THREE from 'three';
import { MyFish } from './MyFish.js';
import { MeshBVH, MeshBVHHelper } from '../lib/three-mesh-bvh/index.module.js';

class MyFlock {
  constructor(options = {}) {
    this.app = options.app || null;
    this.count = options.count || 100;
    this.center = options.center ? options.center.clone() : new THREE.Vector3(0, 1, 0);
    this.spawnRadius = options.spawnRadius || 7.0;
    this.maxSpeed = options.maxSpeed || 1.5;
    this.maxForce = options.maxForce || 0.5;
    this.perception = options.perception || 1.7; // neighbor radius (user default)
    this.separationDist = options.separationDist || 2.2; // increased: more space between fish

  // rule weights
  this.wSeparation = options.wSeparation ?? 3.7; // stronger separation
    this.wAlignment = options.wAlignment ?? 1.7; // less alignment
    this.wCohesion = options.wCohesion ?? 1.5; // less cohesion
    this.maxNeighbors = Math.max(1, options.maxNeighbors ?? 64);
      this.neighborCacheTTL = Math.max(0, options.neighborCacheTTL ?? 1);

  // Grouped spawning support
  this.groupCount = (options.groupCount !== undefined) ? options.groupCount : 6;
  this.groupSize = (options.groupSize !== undefined) ? options.groupSize : 25;
  this.groupSpread = options.groupSpread || Math.max(2.0, this.spawnRadius);
  // leaders: one leader per group
  this.leaders = [];
  this.leaderRadius = options.leaderRadius || 3.0; // units within which attraction applies
  this.leaderWeight = options.leaderWeight || 2; // further reduced: leader attraction
  this.leaderPaths = options.leaderPaths || null; // optional array of keyframes per leader
  this.leaderNeighborWeight = options.leaderNeighborWeight ?? 1.0; // weight when counting leaders as neighbors
  // leader avoidance tuning: how strongly leaders avoid avoidTargets and extra margin
  this.leaderAvoidWeight = options.leaderAvoidWeight ?? 1.5;
  this.leaderAvoidMargin = options.leaderAvoidMargin ?? 1.0;
  // when fleeing, multiply leader maxSpeed/maxForce by this factor
  this.leaderFleeSpeedFactor = options.leaderFleeSpeedFactor ?? 2.0;
  // minimum allowed Y for leaders (prevent going below plane)
  // Raise default so leaders/boids are not hugging the plane
  this.leaderMinY = options.leaderMinY ?? 2.0;
  // maximum allowed Y for leaders
  this.leaderMaxY = options.leaderMaxY ?? 10.0;
  // scene bounds used to clamp generated keyframes (same as containment bounds in update)
  this.sceneBounds = options.sceneBounds ?? 12.0;
  // how tightly fish are clustered around their group's center
  this.intraGroupRadius = options.intraGroupRadius ?? Math.min(1.0, this.spawnRadius * 0.25);
  // per-group path guidance (blend with flocking)
  this.groupPaths = options.groupPaths || null; // optional array of keyframe arrays per group
  this.pathWeight = options.pathWeight ?? 0.3; // how strongly boids follow group path
  this.groupPathSpeeds = options.groupPathSpeeds || null; // optional per-group time scale
    this._groupPathTimes = [];
  // ensure new boids start near leaders to avoid getting lost
  this.spawnNearLeader = (options.spawnNearLeader !== undefined) ? options.spawnNearLeader : true;

  // BVH debug logging helpers
  this._lastBVHMode = false;
    this._perfLogCounter = 0;
    this._perfSamples = {
      frame: 0,
      neighborTime: 0,
      avoidanceTime: 0,
      collisionTime: 0,
      totalTime: 0,
      boidCount: 0
    };
    this._frameId = 0;
    this._neighborCache = [];
  // shared texture references (passed from MyContents) - used to avoid per-fish texture loads
  this.scalesTexture = options.scalesTexture || null;
    this._sharedNeighborSphere = new THREE.Sphere();

    this.group = new THREE.Group();
    this.boids = [];
    this.avoidTargets = [];

    // BVH support for boid proximity queries
    this.bvhGeometry = null; // BufferGeometry used to index boid positions as tiny triangles
    this._bvhTriangleSize = 0.06; // small triangle extent around boid position
    this._bvhNeedsRebuild = true;

    // If groups requested, compute total and centers
    if (this.groupCount > 1) {
      this.count = this.groupCount * this.groupSize;
    }
    
    

    const groupCenters = [];
    if (this.groupCount > 1) {
      for (let g = 0; g < this.groupCount; g++) {
        const gx = this.center.x + (Math.random() * 2 - 1) * this.groupSpread;
        const gy = this.center.y + (Math.random() * 0.6 - 0.3);
        const gz = this.center.z + (Math.random() * 2 - 1) * this.groupSpread;
        groupCenters.push(new THREE.Vector3(gx, gy, gz));
      }
    } else {
      groupCenters.push(this.center.clone());
    }

    // optional per-boid colors provided by caller
    let providedColors = null;
    if (options.colors && Array.isArray(options.colors) && options.colors.length > 0) {
      providedColors = options.colors.map(c => (c && c.isColor) ? c.clone() : new THREE.Color(c));
    }
    let providedColorIdx = 0;

    // spawn boids
    for (let g = 0; g < groupCenters.length; g++) {
      const centerG = groupCenters[g];
      const baseHue = (Math.random() * 0.6) + 0.05 + (g / Math.max(1, groupCenters.length)) * 0.2;
      const howMany = this.groupCount > 1 ? this.groupSize : this.count;
      for (let k = 0; k < howMany; k++) {
        // increase vertical jitter so boids spawn higher above the plane
        const pos = new THREE.Vector3(
          centerG.x + (Math.random() * 2 - 1) * this.intraGroupRadius,
          centerG.y + (Math.random() * 1.6 - 0.8),
          centerG.z + (Math.random() * 2 - 1) * this.intraGroupRadius
        );
        const size = 0.06 + Math.random() * 0.30; // 0.06 .. 0.36
        const bodyLength = Math.max(0.25, size * 0.9);
        const bodyWidth  = Math.max(0.06, size * 0.9);
        const bodyHeight = Math.max(0.06, size * 1.4);
        const tailLength = Math.max(0.12, size * 2.2);
        const tailWidth  = Math.max(0.04, size * 0.45);
        const tailHeight = Math.max(0.06, size * 0.75);
        // choose color: use provided per-boid colors if present, otherwise per-group hue
        let color;
        if (providedColors) {
          color = providedColors[providedColorIdx % providedColors.length].clone();
          providedColorIdx++;
        } else {
          const hue = baseHue + (Math.random() - 0.5) * 0.08;
          color = new THREE.Color().setHSL(hue, 0.6, 0.5);
        }
        const speedFactor = 0.6 + Math.random() * 0.8; // 0.6 .. 1.4
        const fish = new MyFish({ size: size, color: color, basePos: pos, phase: Math.random() * Math.PI * 2, speed: this.maxSpeed * speedFactor,
          bodyLength: bodyLength, bodyWidth: bodyWidth, bodyHeight: bodyHeight,
          tailLength: tailLength, tailWidth: tailWidth, tailHeight: tailHeight, scalesTexture: this.scalesTexture, group: g });
        fish.position.copy(pos);
        const dir = new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5) * 0.2, (Math.random() - 0.5)).normalize();
        const vel = dir.multiplyScalar(this.maxSpeed * (0.4 + Math.random() * 0.8));
        this.group.add(fish);
        this.boids.push({ fish, vel, group: g });
      }
    }

    // initialize BVH geometry for boids
    this._initBVHGeometry();

    // Create one leader per group. Leaders are visible MyFish instances, slightly larger,
    // follow keyframed paths, and are not part of the boid list.
    for (let g = 0; g < groupCenters.length; g++) {
      const lc = groupCenters[g];
      // choose leader color distinct from group hue
      const leaderHue = (Math.random() * 0.5) + 0.5;
      const leaderColor = new THREE.Color().setHSL(leaderHue, 0.7, 0.55);
  const leaderSize = 0.9; // base scale factor for leader (MyFish uses `size` scalar) - reduced to be slightly smaller
  const leader = new MyFish({ size: leaderSize, color: leaderColor, basePos: lc.clone(), phase: Math.random() * Math.PI * 2, speed: this.maxSpeed * 1.05, scalesTexture: this.scalesTexture });
      leader.position.copy(lc);
      // assign a path: use provided leaderPaths[g] if available, otherwise generate a small circular path around lc
      let keyframes = null;
      if (Array.isArray(this.leaderPaths) && this.leaderPaths[g]) {
        keyframes = this.leaderPaths[g];
      } else {
        // build a more random path: keyframes spread across the plane but clamped to scene bounds
        const K = options.leaderKeyframeCount || 6; // number of keyframes per leader
        // how far from the leader/group center keyframes may be placed (plane extent)
        let planeExtent = options.leaderPlaneExtent || Math.max(8.0, this.groupSpread || this.spawnRadius || 7.0);
        // clamp planeExtent so we don't generate keyframes outside the scene bounds
        planeExtent = Math.min(planeExtent, Math.max(1.0, this.sceneBounds - 1.0));
        const minY = this.leaderMinY;
        const maxY = this.leaderMaxY;
        keyframes = [];
        let tt = 0;
        for (let k = 0; k < K; k++) {
          // sample positions across a broad area (not strictly circular)
          let px = lc.x + (Math.random() * 2 - 1) * planeExtent;
          // allow larger vertical variation for leader keyframes so leaders can roam higher
          // sample uniformly within the allowed vertical band to avoid clustering at minY
          let py = THREE.MathUtils.lerp(minY + 0.5, maxY - 0.5, Math.random());
          let pz = lc.z + (Math.random() * 2 - 1) * planeExtent;
          // clamp to scene bounds so leaders do not wander outside containment
          const limit = Math.max(1.0, this.sceneBounds - 1.0);
          px = THREE.MathUtils.clamp(px, -limit, limit);
          pz = THREE.MathUtils.clamp(pz, -limit, limit);
          // random time spacing so the path doesn't feel perfectly periodic
          const dt = 1.5 + Math.random() * 2.5; // 1.5 .. 4.0 seconds
          keyframes.push({ pos: new THREE.Vector3(px, py, pz), t: tt });
          tt += dt;
        }
      }
      // clamp any keyframes (provided or generated) to scene bounds and allowed vertical range
      if (keyframes && Array.isArray(keyframes)) {
        const limit = Math.max(1.0, this.sceneBounds - 1.0);
        for (let kf of keyframes) {
          if (kf && kf.pos instanceof THREE.Vector3) {
            kf.pos.x = THREE.MathUtils.clamp(kf.pos.x, -limit, limit);
            kf.pos.z = THREE.MathUtils.clamp(kf.pos.z, -limit, limit);
            kf.pos.y = THREE.MathUtils.clamp(kf.pos.y, this.leaderMinY, this.leaderMaxY);
          }
        }
      }
      if (keyframes) leader.setPath(keyframes, { loop: true, followOrientation: true, offset: new THREE.Vector3(0,0,0) });
      this.group.add(leader);
      this.leaders.push(leader);
    }

    // Optionally reseat newly spawned boids near their group's leader so they start together
    if (this.spawnNearLeader && this.leaders && this.leaders.length > 0) {
      const horiz = Math.max(0.3, this.intraGroupRadius * 0.5);
      const vert = Math.max(0.15, this.intraGroupRadius * 0.25);
      for (let i = 0; i < this.boids.length; i++) {
        const bi = this.boids[i];
        const L = this.leaders[Math.min(bi.group || 0, this.leaders.length - 1)];
        if (!L) continue;
        const offset = new THREE.Vector3(
          (Math.random() * 2 - 1) * horiz,
          (Math.random() * 2 - 1) * vert,
          (Math.random() * 2 - 1) * horiz
        );
        bi.fish.position.copy(L.position).add(offset);
        // ensure within a comfortable distance from leader
        const toLeader = L.position.clone().sub(bi.fish.position);
        const d = toLeader.length();
        const desired = this.leaderRadius * 0.6;
        if (d > desired) {
          toLeader.setLength(Math.max(0, d - desired));
          bi.fish.position.add(toLeader);
        }
        // set initial velocity to follow/orbit the leader
        const up = new THREE.Vector3(0, 1, 0);
        let dir = new THREE.Vector3().crossVectors(toLeader, up);
        if (dir.lengthSq() < 1e-6) dir = toLeader.clone();
        if (dir.lengthSq() < 1e-6) dir.set((Math.random() - 0.5), (Math.random() - 0.5) * 0.2, (Math.random() - 0.5));
        dir.normalize();
        const baseSpeed = this.maxSpeed * (0.45 + Math.random() * 0.5);
        bi.vel.copy(dir.multiplyScalar(baseSpeed));
      }
      // mark BVH as dirty since we moved boids
      this._bvhNeedsRebuild = true;
    }

    // prepare group paths (generate defaults if not provided)
    this.groupPaths = this.groupPaths || [];
    for (let g = 0; g < groupCenters.length; g++) {
      if (!this.groupPaths[g]) {
        // generate a gentle loop around the group center
        const lc = groupCenters[g];
        const r = Math.max(0.5, Math.min(3.0, this.spawnRadius * 0.6));
        const kfs = [];
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const px = lc.x + Math.cos(a) * r;
          const py = lc.y + Math.sin(a) * (r * 0.15);
          const pz = lc.z + Math.sin(a) * r * 0.6;
          kfs.push({ pos: new THREE.Vector3(px, py, pz), t: k * 2.0 });
        }
        this.groupPaths[g] = kfs;
      }
      this._groupPathTimes[g] = Math.random() * (this.groupPaths[g][this.groupPaths[g].length - 1].t || 6);
    }
    this._neighborCache = this.boids.map(() => ({ frame: -Infinity, data: [] }));
  }

  // Simple keyframe sampler (linear) returns { pos, tangent }
  _sampleKeyframes(path, t) {
    if (!Array.isArray(path) || path.length === 0) return null;
    const n = path.length;
    const duration = path[n - 1].t || 1.0;
    // loop
    t = t % duration;
    if (t < 0) t += duration;
    // find segment
    let i = 0;
    while (i < n - 1 && t > path[i + 1].t) i++;
    const a = path[i];
    const b = path[Math.min(i + 1, n - 1)];
    const segDur = Math.max(1e-6, b.t - a.t);
    const alpha = (t - a.t) / segDur;
    const pos = new THREE.Vector3().lerpVectors(a.pos, b.pos, alpha);
    const tangent = new THREE.Vector3().subVectors(b.pos, a.pos).normalize();
    return { pos, tangent };
  }

  // Initialize BVH geometry that represents each boid as a tiny triangle
  _initBVHGeometry() {
    const boidCount = this.boids ? this.boids.length : 0;
    // 3 vertices per boid, 3 components per vertex
    const posArray = new Float32Array(boidCount * 3 * 3);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
    // compute index implicitly (triangles are sequential groups of 3)
    this.bvhGeometry = geom;
    if (boidCount > 0) this._bvhNeedsRebuild = true;
  }

  // Update BVH geometry vertex positions to current boid positions and rebuild bounds tree
  _updateBVHGeometry() {
    if (!this.bvhGeometry) this._initBVHGeometry();
    const boidCount = this.boids.length;
    const posAttr = this.bvhGeometry.getAttribute('position');
    const arr = posAttr.array;
    const s = this._bvhTriangleSize;
    for (let i = 0; i < boidCount; i++) {
      const p = this.boids[i].fish.position;
      const base = i * 9; // 3 verts * 3 components
      // tiny triangle around position (in local coordinates)
      arr[base + 0] = p.x + s;
      arr[base + 1] = p.y;
      arr[base + 2] = p.z;

      arr[base + 3] = p.x - s;
      arr[base + 4] = p.y + s;
      arr[base + 5] = p.z;

      arr[base + 6] = p.x - s;
      arr[base + 7] = p.y - s;
      arr[base + 8] = p.z;
    }
    posAttr.needsUpdate = true;
    // rebuild BVH
    try {
      const bvhOpts = (this.app && this.app.contents && this.app.contents.bvhOptions) ? this.app.contents.bvhOptions : undefined;
      if (this._lastBVHMode) {
        //console.debug('[BVH] rebuilding geometry for', boidCount, 'boids');
      }
      this.bvhGeometry.boundsTree = new MeshBVH(this.bvhGeometry, bvhOpts);
      this._bvhNeedsRebuild = false;
    } catch (e) {
      // ignore if build fails
    }
  }

  // Query boid neighbors using BVH; returns array of boid indices
  _queryNeighborsBVH(center, radius, maxCount = Infinity, targetArray = null) {
    const result = targetArray || [];
    result.length = 0;
    if (!this.bvhGeometry || !this.bvhGeometry.boundsTree) return result;
    const sphere = this._sharedNeighborSphere;
    sphere.center.copy(center);
    sphere.radius = radius;
    const limit = (typeof maxCount === 'number' && maxCount > 0) ? maxCount : Infinity;
    this.bvhGeometry.boundsTree.shapecast({
      intersectsBounds: box => box.intersectsSphere(sphere),
      intersectsTriangle: (tri, triangleIndex) => {
        // triangleIndex corresponds to the triangle index in the BVH geometry.
        // We created one triangle per boid (triangles are sequential), so the
        // triangleIndex maps directly to a boid index. Guard and dedupe.
        const boidIdx = Math.floor(triangleIndex);
        if (boidIdx >= 0 && boidIdx < this.boids.length && result.indexOf(boidIdx) === -1) {
          result.push(boidIdx);
        }
        if (result.length >= limit) {
          return true;
        }
        return false;
      }
    });
    return result;
  }

  // Create a debug mesh + helper for the current BVH. Adds an internal mesh and helper objects.
  createBVHHelper(depth = 10) {
    if (!this.bvhGeometry) this._initBVHGeometry();
    if (!this.bvhGeometry.boundsTree) {
      try {
        const bvhOpts = (this.app && this.app.contents && this.app.contents.bvhOptions) ? this.app.contents.bvhOptions : undefined;
        this.bvhGeometry.boundsTree = new MeshBVH(this.bvhGeometry, bvhOpts);
      } catch (e) {}
    }
    if (this._bvhMesh && this._bvhHelper) return; // already created
    try {
      const mat = new THREE.MeshBasicMaterial({ color: 0x00ff00, wireframe: true, visible: false });
      this._bvhMesh = new THREE.Mesh(this.bvhGeometry, mat);
      this._bvhMesh.frustumCulled = false;
      this._bvhHelper = new MeshBVHHelper(this._bvhMesh, depth);
      this._bvhHelper.visible = false;
    } catch (e) {
      // ignore helper creation errors
    }
  }

  // Add or remove BVH helper from the scene
  setBVHHelperVisible(visible, scene) {
    if (!this._bvhMesh || !this._bvhHelper) this.createBVHHelper();
    if (!this._bvhMesh || !this._bvhHelper) return;
    this._bvhMesh.visible = visible;
    this._bvhHelper.visible = visible;
    if (visible) {
      if (scene && !this._bvhMesh.parent) scene.add(this._bvhMesh);
      if (scene && !this._bvhHelper.parent) scene.add(this._bvhHelper);
    } else {
      if (this._bvhHelper.parent) this._bvhHelper.parent.remove(this._bvhHelper);
      if (this._bvhMesh.parent) this._bvhMesh.parent.remove(this._bvhMesh);
    }
  }

  /**
   * Add an object to avoid
   * @param {THREE.Object3D} target
   * @param {number} radius distance within which boids try to avoid
   * @param {number} weight strength of avoidance
   */
  addAvoidTarget(target, radius = 2.0, weight = 2.5) {
    this.avoidTargets.push({ target, radius, weight });
  }

  // limit vector length
  _limit(vec, max) {
    const l = vec.length();
    if (l > max) vec.multiplyScalar(max / l);
  }
  update(delta) {
    if (!delta) return;
    this._frameId++;
    const frameStart = (typeof performance !== 'undefined') ? performance.now() : Date.now();
    let neighborTime = 0;
    let avoidanceTime = 0;
    let collisionTime = 0;
    // update obstacles in contents so collision queries are fresh
    try {
      if (this.app && this.app.contents && typeof this.app.contents._updateObstacles === 'function') {
        this.app.contents._updateObstacles();
      }
    } catch (e) {}
    // advance leaders so their paths and animations progress
    if (this.leaders && this.leaders.length > 0) {
      for (let L of this.leaders) {
        if (!L) continue;
        // ensure we remember the original path offset so we can restore it
        if (!L._originalPathOffset) L._originalPathOffset = (L._pathOffset ? L._pathOffset.clone() : new THREE.Vector3(0,0,0));
        // compute avoidance offset from any avoidTargets (simple repulsion)
        let avoidOffset = new THREE.Vector3();
        if (this.avoidTargets && this.avoidTargets.length > 0) {
          for (let at of this.avoidTargets) {
            if (!at || !at.target) continue;
            const targetPos = new THREE.Vector3();
            // use world position of the avoid target
            at.target.getWorldPosition(targetPos);
            const d = L.position.distanceTo(targetPos);
            const effectiveRadius = (at.radius || 2.0) + this.leaderAvoidMargin;
            if (d > 1e-4 && d < effectiveRadius) {
              // bounded falloff so effect increases as leader gets closer to the danger
              const fall = 1 - (d / effectiveRadius);
              const weightFall = fall * fall;
              const strength = (at.weight || 1.0) * weightFall * this.leaderAvoidWeight;
              const dir = L.position.clone().sub(targetPos).normalize();
              // scale by effectiveRadius to produce a meaningful offset
              avoidOffset.add(dir.multiplyScalar(strength * effectiveRadius * 0.5));
            }
          }
        }
  // apply avoidance offset to leader's path offset (so MyFish follows path+offset)
  L._avoidOffset = avoidOffset;
  L._pathOffset = L._originalPathOffset.clone().add(avoidOffset);
  // ensure the path offset does not push the leader below the minimum Y
  if (L._pathOffset) L._pathOffset.y = Math.max(L._pathOffset.y, this.leaderMinY);
        // if leader is actively avoiding, temporarily boost its movement capability
        const isAvoiding = avoidOffset.lengthSq() > 1e-6;
        if (isAvoiding) {
          if (L._originalMaxSpeed === undefined) L._originalMaxSpeed = L.maxSpeed !== undefined ? L.maxSpeed : (this.maxSpeed || 1.5);
          if (L._originalMaxForce === undefined) L._originalMaxForce = L.maxForce !== undefined ? L.maxForce : (this.maxForce || 0.5);
          L.maxSpeed = L._originalMaxSpeed * this.leaderFleeSpeedFactor;
          L.maxForce = L._originalMaxForce * this.leaderFleeSpeedFactor;
        }
        if (typeof L.update === 'function') L.update(delta);
        // clamp leader position so it stays strictly inside scene bounds
        if (L.position) {
          const minY = this.leaderMinY;
          const maxY = this.leaderMaxY;
          const limit = Math.max(1.0, this.sceneBounds - 1.0);
          // clamp X/Z to scene bounds and Y to allowed vertical range
          L.position.x = THREE.MathUtils.clamp(L.position.x, -limit, limit);
          L.position.z = THREE.MathUtils.clamp(L.position.z, -limit, limit);
          L.position.y = THREE.MathUtils.clamp(L.position.y, minY, maxY);
          // if leader has velocity, nudge it inward if it was clamped
          if (L.velocity) {
            if (L.position.x === -limit && L.velocity.x < 0) L.velocity.x = Math.abs(L.velocity.x) * 0.2;
            if (L.position.x === limit && L.velocity.x > 0) L.velocity.x = -Math.abs(L.velocity.x) * 0.2;
            if (L.position.z === -limit && L.velocity.z < 0) L.velocity.z = Math.abs(L.velocity.z) * 0.2;
            if (L.position.z === limit && L.velocity.z > 0) L.velocity.z = -Math.abs(L.velocity.z) * 0.2;
            // keep vertical velocity within bounds
            if (L.position.y === minY && L.velocity.y < 0) L.velocity.y = Math.abs(L.velocity.y) * 0.2;
            if (L.position.y === maxY && L.velocity.y > 0) L.velocity.y = -Math.abs(L.velocity.y) * 0.2;
          }
        }
        // restore original leader movement parameters after update so normal path-following resumes
        if (isAvoiding) {
          L.maxSpeed = L._originalMaxSpeed;
          L.maxForce = L._originalMaxForce;
        }
      }
    }
    // spatial neighbor search - use BVH when available and enabled
    const useBVHGlobal = (this.app && this.app.contents && this.app.contents.enableBVH && this.bvhGeometry);
    if (useBVHGlobal !== this._lastBVHMode) {
      this._lastBVHMode = useBVHGlobal;
    }
    if (useBVHGlobal) {
      try { this._updateBVHGeometry(); } catch (e) {}
    }
    if (!this._neighborCache || this._neighborCache.length !== this.boids.length) {
      this._neighborCache = this.boids.map(() => ({ frame: -Infinity, data: [] }));
    }
    for (let i = 0; i < this.boids.length; i++) {
      const bi = this.boids[i];
      const posi = bi.fish.position;
      const vel_i = bi.vel;

      let steerSeparation = new THREE.Vector3();
      let steerAlignment = new THREE.Vector3();
      let steerCohesion = new THREE.Vector3();
      let total = 0;

      const useBVH = useBVHGlobal;
      const neighborStart = (typeof performance !== 'undefined') ? performance.now() : Date.now();
      if (useBVH) {
        const cacheEntry = this._neighborCache[i] || (this._neighborCache[i] = { frame: -Infinity, data: [] });
        if (!cacheEntry.data) cacheEntry.data = [];
        if ((this._frameId - cacheEntry.frame) > this.neighborCacheTTL) {
          this._queryNeighborsBVH(posi, this.perception, this.maxNeighbors, cacheEntry.data);
          cacheEntry.frame = this._frameId;
        }
        const neigh = cacheEntry.data;
        for (let idx of neigh) {
          if (idx === i) continue;
          const bj = this.boids[idx];
          const posj = bj.fish.position;
          const d = posi.distanceTo(posj);
          if (d < this.perception && d > 0) {
            const diff = posi.clone().sub(posj);
            diff.divideScalar(d || 1);
            steerSeparation.add(diff);
            steerAlignment.add(bj.vel);
            steerCohesion.add(posj);
            total++;
          }
        }
      } else {
        for (let j = 0; j < this.boids.length; j++) {
          if (i === j) continue;
          const bj = this.boids[j];
          const posj = bj.fish.position;
          const d = posi.distanceTo(posj);
          if (d < this.perception && d > 0) {
            // separation (push away, stronger when closer)
            const diff = posi.clone().sub(posj);
            diff.divideScalar(d || 1);
            steerSeparation.add(diff);
            // alignment (match velocity)
            steerAlignment.add(bj.vel);
            // cohesion (move toward average position)
            steerCohesion.add(posj);
            total++;
          }
        }
  }
  neighborTime += ((typeof performance !== 'undefined') ? performance.now() : Date.now()) - neighborStart;

      // include leaders as neighbors for separation/alignment/cohesion, weighted
      if (this.leaders && this.leaders.length > 0) {
        for (let L of this.leaders) {
          if (!L) continue;
          const lpos = L.position; // local pos in the flock group
          const dL = posi.distanceTo(lpos);
          if (dL < this.perception && dL > 0) {
            const diffL = posi.clone().sub(lpos);
            diffL.divideScalar(dL || 1).multiplyScalar(this.leaderNeighborWeight);
            steerSeparation.add(diffL);
            // leaders may have velocity in their MyFish object
            if (L.velocity) steerAlignment.add(L.velocity.clone().multiplyScalar(this.leaderNeighborWeight));
            steerCohesion.add(lpos.clone().multiplyScalar(this.leaderNeighborWeight));
            total += this.leaderNeighborWeight;
          }
        }
      }

  if (total > 0) {
        // Separation
        steerSeparation.divideScalar(total);
        if (steerSeparation.lengthSq() > 0) {
          steerSeparation.normalize().multiplyScalar(this.maxSpeed).sub(vel_i);
          this._limit(steerSeparation, this.maxForce);
        }

        // Alignment
        steerAlignment.divideScalar(total);
        steerAlignment.normalize().multiplyScalar(this.maxSpeed).sub(vel_i);
        this._limit(steerAlignment, this.maxForce);

        // Cohesion
        steerCohesion.divideScalar(total);
        steerCohesion.sub(posi);
        if (steerCohesion.lengthSq() > 0) {
          steerCohesion.normalize().multiplyScalar(this.maxSpeed).sub(vel_i);
          this._limit(steerCohesion, this.maxForce);
        }
      }
      // avoidance for dangerous targets (e.g., submarine)
      let steerAvoid = new THREE.Vector3();
      let avoidCount = 0;
      const avoidStart = (typeof performance !== 'undefined') ? performance.now() : Date.now();
      if (this.avoidTargets && this.avoidTargets.length > 0) {
        for (let at of this.avoidTargets) {
          if (!at || !at.target) continue;
          const targetPos = new THREE.Vector3();
          // use world position (handles nested objects)
          at.target.getWorldPosition(targetPos);
          const dT = posi.distanceTo(targetPos);
          if (dT > 0 && dT < (at.radius || 2.0)) {
            // stronger repulsion when very close, and also boost speed
            const diffT = posi.clone().sub(targetPos).normalize();
            const closeFactor = 1.0 - (dT / (at.radius || 2.0)); // 0 (far edge) .. 1 (on top)
            const strength = (at.weight || 1.0) * (1.0 + 4.0 * closeFactor);
            steerAvoid.add(diffT.multiplyScalar(strength / Math.max(dT, 0.001)));
            avoidCount++;
          }
        }
      }
      avoidanceTime += ((typeof performance !== 'undefined') ? performance.now() : Date.now()) - avoidStart;

      // collisions with scene obstacles — use simple sphere-approx avoidance (fast broadphase only)
      const collisionStart = (typeof performance !== 'undefined') ? performance.now() : Date.now();
      try {
        if (this.app && this.app.contents && this.app.contents.enableCollisions) {
          const contents = this.app.contents;
          const boidRadius = (bi.fish.size !== undefined) ? Math.max(0.02, bi.fish.size * 0.4) : 0.12;
          // Find nearby obstacle spheres (fast broadphase)
          const nearby = contents.getObstaclesNear(posi, boidRadius + 0.1);
          if (nearby && nearby.length > 0) {
            for (const o of nearby) {
              if (!o || !o.center) continue;
              const d = posi.distanceTo(o.center);
              const allowed = (o.radius || 0) + boidRadius;
              if (d < allowed && d > 0) {
                const penetration = allowed - d;
                const dir = posi.clone().sub(o.center).normalize();
                const push = dir.clone().multiplyScalar(penetration * 1.2);
                bi.fish.position.add(push);
                vel_i.add(dir.multiplyScalar(this.maxSpeed * 0.6));
                // throttle debug logs
                try {
                  const now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
                  if (contents && (now - (contents._lastCollisionLog || 0) > 500)) {
                    contents._lastCollisionLog = now;
                  }
                } catch (e) {}
              } else if (d <= 1e-6) {
                // degenerate case: push randomly
                const dir = new THREE.Vector3((Math.random() - 0.5), 0, (Math.random() - 0.5)).normalize();
                const push = dir.multiplyScalar(0.05);
                bi.fish.position.add(push);
                vel_i.add(dir.multiplyScalar(this.maxSpeed * 0.3));
              }
            }
          }
        }
      } catch (e) {}
      collisionTime += ((typeof performance !== 'undefined') ? performance.now() : Date.now()) - collisionStart;

      // Reduce separation weight if a leader is close (following a leader)
      let separationWeight = this.wSeparation;
      let leaderNearby = false;
      if (this.leaders && this.leaders.length > 0) {
        for (let L of this.leaders) {
          if (!L) continue;
          const dL = posi.distanceTo(L.position);
          if (dL < this.leaderRadius) {
            leaderNearby = true;
            break;
          }
        }
      }
      if (leaderNearby) separationWeight *= 0.45; // reduce separation when following leader
      const accel = new THREE.Vector3();
      accel.add(steerSeparation.multiplyScalar(separationWeight));
      accel.add(steerAlignment.multiplyScalar(this.wAlignment));
      accel.add(steerCohesion.multiplyScalar(this.wCohesion));

      if (avoidCount > 0) {
        steerAvoid.divideScalar(avoidCount);
        // Make boids much faster than the submarine when close
        // Assume submarine max speed is 5, so use 7 for boids
        const panicSpeed = 10.0;
        steerAvoid.normalize().multiplyScalar(panicSpeed).sub(vel_i);
        this._limit(steerAvoid, panicSpeed * 2.0); // allow very strong force
        accel.add(steerAvoid);
      }

  // attraction to leaders (one per group). Bounded quadratic falloff: strength increases as
      // distance decreases, but remains stable near zero distance.
      if (this.leaders && this.leaders.length > 0) {
        // accumulate weighted direction vectors toward leaders (bounded quadratic falloff)
        const sumDir = new THREE.Vector3();
        let attractCount = 0;
        for (let L of this.leaders) {
          if (!L) continue;
          const leaderPos = L.position; // local position
          const dL = posi.distanceTo(leaderPos);
          if (dL > 0 && dL < this.leaderRadius) {
            const dir = leaderPos.clone().sub(posi).normalize();
            const fall = 1 - (dL / this.leaderRadius);
            const weightFall = fall * fall; // bounded
            sumDir.add(dir.multiplyScalar(weightFall));
            attractCount++;
          }
        }
        if (attractCount > 0) {
          // average direction toward leaders
          sumDir.divideScalar(attractCount);
          if (sumDir.lengthSq() > 1e-6) {
            sumDir.normalize();
            // compute a direct attraction acceleration toward leaders
            const attractionAccel = sumDir.multiplyScalar(this.maxForce * this.leaderWeight);
            accel.add(attractionAccel);
          }
        }
      }

      // path-following guidance (per-group). Blend a steering toward the group's current
      // path sample so boids follow a smooth group-level lane while still flocking.
      if (this.groupPaths && this.groupPaths.length > 0) {
        const grp = bi.group || 0;
        const path = this.groupPaths[grp];
        if (path) {
          // advance group's path time
          const speedScale = (this.groupPathSpeeds && this.groupPathSpeeds[grp]) ? this.groupPathSpeeds[grp] : 1.0;
          this._groupPathTimes[grp] = (this._groupPathTimes[grp] || 0) + delta * speedScale;
          const sample = this._sampleKeyframes(path, this._groupPathTimes[grp]);
          if (sample) {
            const desiredPos = sample.pos;
            const toPath = desiredPos.clone().sub(posi);
            const distToPath = toPath.length();
            if (distToPath > 1e-4) {
              const desiredVel = toPath.normalize().multiplyScalar(this.maxSpeed);
              const steerPath = desiredVel.sub(vel_i);
              this._limit(steerPath, this.maxForce);
              accel.add(steerPath.multiplyScalar(this.pathWeight));
            }
          }
        }
      }

  // allow more vertical influence so boids can climb from the floor
  accel.y *= 0.35;
  // small random jitter to break symmetry (mostly horizontal)
  const jitter = (Math.random() - 0.5) * 0.08;
  accel.add(new THREE.Vector3((Math.random() - 0.5) * jitter, (Math.random() - 0.5) * jitter * 0.08, (Math.random() - 0.5) * jitter));

      // add persistent random wander to prevent staleness
      const wanderStrength = 0.18;
      const wander = new THREE.Vector3(
        (Math.random() - 0.5) * wanderStrength,
        (Math.random() - 0.5) * wanderStrength * 0.5,
        (Math.random() - 0.5) * wanderStrength
      );
      vel_i.add(accel.multiplyScalar(delta)).add(wander.multiplyScalar(delta));
      // small damping
      vel_i.multiplyScalar(0.985);
      this._limit(vel_i, this.maxSpeed);

      // safety: if velocity collapsed to (almost) zero, give a small random nudge so the boid
      // doesn't become permanently stationary. This avoids cases where forces cancel out
      // and leave vel == 0 until a large external steer occurs.
      if (vel_i.lengthSq() < 1e-6) {
        const rnd = new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5) * 0.2, (Math.random() - 0.5)).normalize();
        vel_i.copy(rnd.multiplyScalar(0.15 * this.maxSpeed));
      }

  // containment: pre-emptive steering near edges (use configured sceneBounds)
  const bounds = (typeof this.sceneBounds === 'number' && !isNaN(this.sceneBounds)) ? this.sceneBounds : 12;
      const margin = 2.0;
      let nextPos = posi.clone().add(vel_i.clone().multiplyScalar(delta));
  const minY = (typeof this.leaderMinY === 'number') ? this.leaderMinY : 0.05;
  const maxY = (typeof this.leaderMaxY === 'number') ? this.leaderMaxY : 10.0;
  nextPos.y = Math.max(minY, Math.min(maxY, nextPos.y));

      const steerEdge = new THREE.Vector3();
      const distToPosX = bounds - nextPos.x;
      const distToNegX = nextPos.x + bounds;
      const distToPosZ = bounds - nextPos.z;
      const distToNegZ = nextPos.z + bounds;

      if (distToPosX < margin) steerEdge.x -= (margin - distToPosX) / margin;
      if (distToNegX < margin) steerEdge.x += (margin - distToNegX) / margin;
      if (distToPosZ < margin) steerEdge.z -= (margin - distToPosZ) / margin;
      if (distToNegZ < margin) steerEdge.z += (margin - distToNegZ) / margin;

      if (steerEdge.lengthSq() > 1e-6) {
        steerEdge.normalize().multiplyScalar(this.maxSpeed).sub(vel_i);
        this._limit(steerEdge, this.maxForce * 2.0);
        vel_i.add(steerEdge.multiplyScalar(delta * 1.2));
        this._limit(vel_i, this.maxSpeed);
        nextPos = posi.clone().add(vel_i.clone().multiplyScalar(delta));
      }

  // Strictly clamp horizontal bounds so boids never leave scene
  const clampedX = Math.max(-bounds, Math.min(bounds, nextPos.x));
  const clampedZ = Math.max(-bounds, Math.min(bounds, nextPos.z));
  const wasClampedX = (clampedX !== nextPos.x);
  const wasClampedZ = (clampedZ !== nextPos.z);
  nextPos.x = clampedX;
  nextPos.z = clampedZ;

      // if boid is clamped to floor/ceiling, damp/reflect the vertical velocity so it doesn't
      // continuously try to push through the boundary
      if (nextPos.y <= minY + 1e-4) {
        nextPos.y = minY;
        vel_i.y = Math.abs(vel_i.y) * 0.15; // small upward nudge
      } else if (nextPos.y >= maxY - 1e-4) {
        nextPos.y = maxY;
        vel_i.y = -Math.abs(vel_i.y) * 0.15; // bounce back downward slightly
      }

      // If we clamped horizontally, nudge horizontal velocity to keep boid inside
      if (wasClampedX) {
        if (nextPos.x >= bounds) vel_i.x = -Math.abs(vel_i.x) * 0.25; else if (nextPos.x <= -bounds) vel_i.x = Math.abs(vel_i.x) * 0.25;
      }
      if (wasClampedZ) {
        if (nextPos.z >= bounds) vel_i.z = -Math.abs(vel_i.z) * 0.25; else if (nextPos.z <= -bounds) vel_i.z = Math.abs(vel_i.z) * 0.25;
      }

      bi.fish.position.copy(nextPos);

      // orient fish to face velocity (local +X should point along velocity)
      if (vel_i.lengthSq() > 1e-6) {
        const xAxis = vel_i.clone().normalize();
        const worldUp = new THREE.Vector3(0, 1, 0);
        let yAxis = worldUp.clone().sub(xAxis.clone().multiplyScalar(worldUp.dot(xAxis))).normalize();
        if (yAxis.lengthSq() < 1e-6) yAxis = new THREE.Vector3(0, 0, 1);
        const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();
        const m = new THREE.Matrix4();
        m.makeBasis(xAxis, yAxis, zAxis);
        bi.fish.quaternion.setFromRotationMatrix(m);
      }

      // advance fish animation (tail, etc.)
      if (bi.fish && typeof bi.fish.update === 'function') bi.fish.update(delta);
    }
    const frameEnd = (typeof performance !== 'undefined') ? performance.now() : Date.now();
    this._perfSamples.frame++;
    this._perfSamples.neighborTime += neighborTime;
    this._perfSamples.avoidanceTime += avoidanceTime;
    this._perfSamples.collisionTime += collisionTime;
    this._perfSamples.totalTime += (frameEnd - frameStart);
    this._perfSamples.boidCount = this.boids.length;
    if (this._perfSamples.frame % 120 === 0) {
      const f = this._perfSamples.frame;
      console.info('[Perf] avg neighbor:', (this._perfSamples.neighborTime / f).toFixed(3), 'ms, avoidance:', (this._perfSamples.avoidanceTime / f).toFixed(3), 'ms, collision:', (this._perfSamples.collisionTime / f).toFixed(3), 'ms, total update:', (this._perfSamples.totalTime / f).toFixed(3), 'ms for', this._perfSamples.boidCount, 'boids');
      this._perfSamples.frame = 0;
      this._perfSamples.neighborTime = 0;
      this._perfSamples.avoidanceTime = 0;
      this._perfSamples.collisionTime = 0;
      this._perfSamples.totalTime = 0;
    }
  }
}

export { MyFlock };

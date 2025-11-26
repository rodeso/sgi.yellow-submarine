import * as THREE from 'three';
import { MyFish } from './MyFish.js';

class MyFlock {
  constructor(options = {}) {
    this.app = options.app || null;
    this.count = options.count || 100;
    this.center = options.center ? options.center.clone() : new THREE.Vector3(0, 1, 0);
    this.spawnRadius = options.spawnRadius || 7.0;
    this.maxSpeed = options.maxSpeed || 1.5;
    this.maxForce = options.maxForce || 0.5;
    this.perception = options.perception || 1.3; // neighbor radius
    this.separationDist = options.separationDist || 0.7; // desired separation

    // rule weights
    this.wSeparation = options.wSeparation ?? 1.5;
    this.wAlignment = options.wAlignment ?? 2.0;
    this.wCohesion = options.wCohesion ?? 1.3;

    // Grouped spawning support
    this.groupCount = options.groupCount || 1;
    this.groupSize = options.groupSize || this.count;
  this.groupSpread = options.groupSpread || Math.max(2.0, this.spawnRadius);
  // how tightly fish are clustered around their group's center
  this.intraGroupRadius = options.intraGroupRadius ?? Math.min(1.0, this.spawnRadius * 0.25);

    this.group = new THREE.Group();
    this.boids = [];
    this.avoidTargets = [];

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
        const pos = new THREE.Vector3(
          centerG.x + (Math.random() * 2 - 1) * this.intraGroupRadius,
          centerG.y + (Math.random() * 0.25 - 0.125),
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
          tailLength: tailLength, tailWidth: tailWidth, tailHeight: tailHeight });
        fish.position.copy(pos);
        const dir = new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.2) * 0.1, (Math.random() - 0.5)).normalize();
        const vel = dir.multiplyScalar(this.maxSpeed * (0.4 + Math.random() * 0.8));
        this.group.add(fish);
        this.boids.push({ fish, vel });
      }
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
    // simple spatial neighbor search O(n^2) - acceptable for small counts
    for (let i = 0; i < this.boids.length; i++) {
      const bi = this.boids[i];
      const posi = bi.fish.position;
      const vel_i = bi.vel;

      let steerSeparation = new THREE.Vector3();
      let steerAlignment = new THREE.Vector3();
      let steerCohesion = new THREE.Vector3();
      let total = 0;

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

      // combine forces and integrate
      const accel = new THREE.Vector3();
      accel.add(steerSeparation.multiplyScalar(this.wSeparation));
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

  // reduce vertical influence so boids prefer horizontal motion
  accel.y *= 0.2;
  // small random jitter to break symmetry (mostly horizontal)
  const jitter = (Math.random() - 0.5) * 0.08;
  accel.add(new THREE.Vector3((Math.random() - 0.5) * jitter, (Math.random() - 0.5) * jitter * 0.08, (Math.random() - 0.5) * jitter));

      // integrate velocity
      vel_i.add(accel.multiplyScalar(delta));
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

      // containment: pre-emptive steering near edges
      const bounds = 12;
      const margin = 2.0;
      let nextPos = posi.clone().add(vel_i.clone().multiplyScalar(delta));
  const minY = 0.05;
  const maxY = 4.0;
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

      nextPos.x = Math.max(-bounds, Math.min(bounds, nextPos.x));
      nextPos.z = Math.max(-bounds, Math.min(bounds, nextPos.z));

      // if boid is clamped to floor/ceiling, damp/reflect the vertical velocity so it doesn't
      // continuously try to push through the boundary
      if (nextPos.y <= minY + 1e-4) {
        nextPos.y = minY;
        vel_i.y = Math.abs(vel_i.y) * 0.15; // small upward nudge
      } else if (nextPos.y >= maxY - 1e-4) {
        nextPos.y = maxY;
        vel_i.y = -Math.abs(vel_i.y) * 0.15; // bounce back downward slightly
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
  }
}

export { MyFlock };

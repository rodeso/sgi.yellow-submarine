import * as THREE from 'three';
import { MyFish } from './MyFish.js';

class MyFlock {
  constructor(options = {}) {
    this.app = options.app || null;
    this.count = options.count || 20;
    this.center = options.center ? options.center.clone() : new THREE.Vector3(0, 1, 0);
    this.spawnRadius = options.spawnRadius || 2.0;
    this.maxSpeed = options.maxSpeed || 1.5;
    this.maxForce = options.maxForce || 0.5;
    this.perception = options.perception || 1.2; // neighbor radius
    this.separationDist = options.separationDist || 0.5; // desired separation

    // rule weights
    this.wSeparation = options.wSeparation ?? 1.5;
    this.wAlignment = options.wAlignment ?? 1.0;
    this.wCohesion = options.wCohesion ?? 1.0;

    this.group = new THREE.Group();
    this.boids = []; // { fish: MyFish, vel: Vector3 }

    // create boids
    for (let i = 0; i < this.count; i++) {
      const pos = new THREE.Vector3(
        this.center.x + (Math.random() * 2 - 1) * this.spawnRadius,
        this.center.y + (Math.random() * 0.5),
        this.center.z + (Math.random() * 2 - 1) * this.spawnRadius
      );
      const fish = new MyFish({ size: 0.15, basePos: pos, phase: Math.random() * Math.PI * 2 });
      fish.position.copy(pos);
      // initial random velocity
      const vel = new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.2) * 0.1, (Math.random() - 0.5)).normalize().multiplyScalar(this.maxSpeed * 0.5);
      this.group.add(fish);
      this.boids.push({ fish, vel });
    }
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
          // separation
          const diff = posi.clone().sub(posj).normalize().divideScalar(d); // stronger when closer
          steerSeparation.add(diff);
          // alignment
          steerAlignment.add(bj.vel);
          // cohesion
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
        steerAlignment.divideScalar(total).normalize().multiplyScalar(this.maxSpeed).sub(vel_i);
        this._limit(steerAlignment, this.maxForce);

        // Cohesion
        steerCohesion.divideScalar(total);
        steerCohesion = steerCohesion.sub(posi);
        if (steerCohesion.lengthSq() > 0) {
          steerCohesion.normalize().multiplyScalar(this.maxSpeed).sub(vel_i);
          this._limit(steerCohesion, this.maxForce);
        }
      }

      // combine
      const accel = new THREE.Vector3();
      accel.add(steerSeparation.multiplyScalar(this.wSeparation));
      accel.add(steerAlignment.multiplyScalar(this.wAlignment));
      accel.add(steerCohesion.multiplyScalar(this.wCohesion));

      // integrate velocity
      vel_i.add(accel.multiplyScalar(delta));
      // limit speed
      this._limit(vel_i, this.maxSpeed);

      // containment: keep boids inside a rectangular area (don't wrap)
      const bounds = 9.5; // half-size of the plane area
      const nextPos = posi.clone().add(vel_i.clone().multiplyScalar(delta));
      // clamp Y to scene limits
      nextPos.y = Math.max(0.05, Math.min(4.0, nextPos.y));

      // If boid is outside bounds on X or Z, apply a steering force toward the scene center
      const outX = nextPos.x < -bounds || nextPos.x > bounds;
      const outZ = nextPos.z < -bounds || nextPos.z > bounds;
      if (outX || outZ) {
        // desired is vector toward center (preserve current Y for smoothness)
        const centerPos = new THREE.Vector3(this.center.x, nextPos.y, this.center.z);
        const desired = centerPos.clone().sub(posi).normalize().multiplyScalar(this.maxSpeed);
        const steerBack = desired.sub(vel_i);
        this._limit(steerBack, this.maxForce * 2.0); // allow a bit stronger correction
        // apply corrective acceleration directly to velocity (scaled by delta)
        vel_i.add(steerBack.multiplyScalar(delta * 1.5));
        // clamp speed after correction
        this._limit(vel_i, this.maxSpeed);
        // recompute nextPos after correction
        nextPos.copy(posi.clone().add(vel_i.clone().multiplyScalar(delta)));
        // clamp X/Z to bounds so boids don't stick outside
        nextPos.x = Math.max(-bounds, Math.min(bounds, nextPos.x));
        nextPos.z = Math.max(-bounds, Math.min(bounds, nextPos.z));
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

import * as THREE from 'three';
import { MyFish } from './MyFish.js';

class MyFlock {
  constructor(options = {}) {
    this.app = options.app || null;
    this.count = options.count || 60;
    this.center = options.center ? options.center.clone() : new THREE.Vector3(0, 1, 0);
    this.spawnRadius = options.spawnRadius || 2.0;
    this.maxSpeed = options.maxSpeed || 1.5;
    this.maxForce = options.maxForce || 0.5;
    this.perception = options.perception || 0.9; // neighbor radius
    this.separationDist = options.separationDist || 1.8; // desired separation

    // rule weights
    this.wSeparation = options.wSeparation ?? 1.5;
    this.wAlignment = options.wAlignment ?? 1.0;
    this.wCohesion = options.wCohesion ?? 1.5;

    this.group = new THREE.Group();
    this.boids = []; // { fish: MyFish, vel: Vector3 }

    // create boids with varied color, size and speed
    for (let i = 0; i < this.count; i++) {
      const pos = new THREE.Vector3(
        this.center.x + (Math.random() * 2 - 1) * this.spawnRadius,
        this.center.y + (Math.random() * 0.5),
        this.center.z + (Math.random() * 2 - 1) * this.spawnRadius
      );
      // vary size and color per fish
      const size = 0.08 + Math.random() * 0.18; // 0.08 .. 0.26
      const hue = Math.random() * 0.7 + 0.1; // avoid too dark
      const color = new THREE.Color().setHSL(hue, 0.6, 0.5);
      const speedFactor = 0.6 + Math.random() * 0.8; // 0.6 .. 1.4
      const fish = new MyFish({ size: size, color: color, basePos: pos, phase: Math.random() * Math.PI * 2, speed: this.maxSpeed * speedFactor });
      fish.position.copy(pos);
      // initial random velocity with varied speed
      const dir = new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.2) * 0.1, (Math.random() - 0.5)).normalize();
      const vel = dir.multiplyScalar(this.maxSpeed * (0.4 + Math.random() * 0.8));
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

      // combine forces and integrate
      const accel = new THREE.Vector3();
      accel.add(steerSeparation.multiplyScalar(this.wSeparation));
      accel.add(steerAlignment.multiplyScalar(this.wAlignment));
      accel.add(steerCohesion.multiplyScalar(this.wCohesion));

      // small random jitter to break symmetry
      const jitter = (Math.random() - 0.5) * 0.08;
      accel.add(new THREE.Vector3((Math.random() - 0.5) * jitter, (Math.random() - 0.5) * jitter * 0.2, (Math.random() - 0.5) * jitter));

      // integrate velocity
      vel_i.add(accel.multiplyScalar(delta));
      // small damping
      vel_i.multiplyScalar(0.985);
      this._limit(vel_i, this.maxSpeed);

      // containment: pre-emptive steering near edges
      const bounds = 9.5;
      const margin = 2.0;
      let nextPos = posi.clone().add(vel_i.clone().multiplyScalar(delta));
      nextPos.y = Math.max(0.05, Math.min(4.0, nextPos.y));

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

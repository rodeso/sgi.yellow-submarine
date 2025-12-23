import * as THREE from 'three';
import { vertexShader as JetVertex, fragmentShader as JetFragment } from './shaders/JetBubblesShader.js';

class MyBubbleSystem {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.maxParticles = options.maxParticles || 2000;
    this.particleSize = options.size || 0.04;
    this.gravity = options.gravity || new THREE.Vector3(0, -0.2, 0);
    this.areaSize = options.areaSize || 20;

    // GPU-driven attributes
    this.initPos = new Float32Array(this.maxParticles * 3);
    this.vel = new Float32Array(this.maxParticles * 3);
    this.startTime = new Float32Array(this.maxParticles);
    this.life = new Float32Array(this.maxParticles);
    this.pSize = new Float32Array(this.maxParticles);

    this.geometry = new THREE.BufferGeometry();
    // 'position' attribute is still required for bounding and some internal use; set to initPos
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.initPos, 3));
    this.geometry.setAttribute('aInitPos', new THREE.BufferAttribute(this.initPos, 3));
    this.geometry.setAttribute('aVel', new THREE.BufferAttribute(this.vel, 3));
    this.geometry.setAttribute('aStart', new THREE.BufferAttribute(this.startTime, 1));
    this.geometry.setAttribute('aLife', new THREE.BufferAttribute(this.life, 1));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.pSize, 1));

    // ShaderMaterial that computes particle positions in vertex shader using uTime
    const vert = JetVertex;
    const frag = JetFragment;

    const material = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: {
        uTime: { value: 0 },
        uGravity: { value: this.gravity },
        uMap: { value: MyBubbleSystem._buildSprite() },
        uColor: { value: new THREE.Color(0xffffff) },
        uPixelRatio: { value: (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1.0 },
        uSizeMul: { value: 100.0 },
        uAlphaMul: { value: 2.0 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.points = new THREE.Points(this.geometry, material);
    this.points.frustumCulled = false;
    if (this.scene) this.scene.add(this.points);

    // initialize as dead
    for (let i = 0; i < this.maxParticles; i++) {
      this.startTime[i] = -9999;
      this.life[i] = 0.0;
      this.pSize[i] = this.particleSize;
    }

    this._nextIndex = 0;
    this._time = 0.0;
  }

  static _buildSprite() {
    if (MyBubbleSystem._sharedSprite) return MyBubbleSystem._sharedSprite;
    const size = 48;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.02, size * 0.5, size * 0.5, size * 0.5);
    grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.4, 'rgba(230,240,255,1.0)');
    grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipMapLinearFilter;
    tex.generateMipmaps = true;
    MyBubbleSystem._sharedSprite = tex;
    return tex;
  }

  spawnBurst(center, backward, options = {}) {
    // center: Vector3 world pos, backward: unit vector world-space direction
    const count = options.count || 8;
    const spread = options.spread || 0.8;
    const speedMin = options.speedMin || 0.4;
    const speedMax = options.speedMax || 1.2;
    const upMin = options.upMin || 0.2;
    const upMax = options.upMax || 0.8;
    for (let i = 0; i < count; i++) {
      const idx = this._findFreeIndex();
      if (idx === -1) break;
      const px = center.x + (Math.random() - 0.5) * spread;
      const py = center.y + (Math.random() - 0.1) * 0.4;
      const pz = center.z + (Math.random() - 0.5) * spread;
      this.initPos[idx * 3] = px;
      this.initPos[idx * 3 + 1] = py;
      this.initPos[idx * 3 + 2] = pz;

      const backSpeed = speedMin + Math.random() * (speedMax - speedMin);
      const upSpeed = upMin + Math.random() * (upMax - upMin);
      const lateral = new THREE.Vector3((Math.random() - 0.5), 0, (Math.random() - 0.5)).multiplyScalar(0.3 * Math.random());
      const vel = backward.clone().multiplyScalar(backSpeed).add(new THREE.Vector3(0, upSpeed, 0)).add(lateral);
      this.vel[idx * 3] = vel.x;
      this.vel[idx * 3 + 1] = vel.y;
      this.vel[idx * 3 + 2] = vel.z;

      const life = 2.0 + Math.random() * 2.0;
      this.life[idx] = life;
      this.startTime[idx] = this._time; // spawn now
      this.pSize[idx] = this.particleSize * (0.8 + Math.random() * 1.6);
      // write into 'position' attribute for bounding and possible CPU usage
      this.geometry.attributes.position.array[idx * 3] = this.initPos[idx * 3];
      this.geometry.attributes.position.array[idx * 3 + 1] = this.initPos[idx * 3 + 1];
      this.geometry.attributes.position.array[idx * 3 + 2] = this.initPos[idx * 3 + 2];
    }
    this.geometry.attributes.aInitPos.needsUpdate = true;
    this.geometry.attributes.aVel.needsUpdate = true;
    this.geometry.attributes.aStart.needsUpdate = true;
    this.geometry.attributes.aLife.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
    this.geometry.attributes.position.needsUpdate = true;
  }

  /**
   * Spawn a jet/burst originating from a submarine object.
   * Options may include: count, spread, speedMin, speedMax, upMin, upMax, centerLocal
   */
  spawnJetFrom(submarine, options = {}) {
    if (!submarine) return;
    const centerLocal = options.centerLocal || new THREE.Vector3(-1.4, 0.1, 0);
    const spawnRadius = (typeof options.spread === 'number') ? options.spread : 0.8;
    const quat = new THREE.Quaternion();
    submarine.getWorldQuaternion(quat);
    const backward = new THREE.Vector3(-1, 0, 0).applyQuaternion(quat).normalize();
    const worldCenter = centerLocal.clone().applyMatrix4(submarine.matrixWorld);
    const count = (typeof options.count === 'number') ? options.count : (4 + Math.floor(Math.random() * 6));
    this.spawnBurst(worldCenter, backward, {
      count: count,
      spread: spawnRadius,
      speedMin: (typeof options.speedMin === 'number') ? options.speedMin : 0.5,
      speedMax: (typeof options.speedMax === 'number') ? options.speedMax : 1.3,
      upMin: (typeof options.upMin === 'number') ? options.upMin : 0.25,
      upMax: (typeof options.upMax === 'number') ? options.upMax : 0.9
    });
  }

  _findFreeIndex() {
    // search from _nextIndex forward for a dead particle
    for (let i = 0; i < this.maxParticles; i++) {
      const idx = (this._nextIndex + i) % this.maxParticles;
      // dead if life <= 0 or current time exceeded start+life
      const s = this.startTime[idx];
      const l = this.life[idx];
      if (l <= 0.0 || (this._time - s) >= l) {
        this._nextIndex = (idx + 1) % this.maxParticles;
        return idx;
      }
    }
    return -1;
  }

  update(delta) {
    if (!this.points) return;
    // advance internal time and push to shader
    this._time += delta;
    this.points.material.uniforms.uTime.value = this._time;
  }

  dispose() {
    if (this.scene && this.points && this.points.parent === this.scene) this.scene.remove(this.points);
    if (this.points) {
      if (this.points.geometry) this.points.geometry.dispose();
      if (this.points.material) {
        if (this.points.material.map) this.points.material.map.dispose();
        this.points.material.dispose();
      }
    }
    this.points = null;
  }
}

export default MyBubbleSystem;

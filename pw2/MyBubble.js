import * as THREE from 'three';

/**
 * MyBubble: a small, slightly refractive/transparent sphere that rises and wobbles like an air bubble.
 * Usage:
 *   const bubble = new MyBubble({ radius: 0.06, speed: 0.8, envMap: yourEnvMap });
 *   bubble.position.set(x,y,z);
 *   scene.add(bubble);
 *   // in your animation loop: bubble.update(delta);
 */
class MyBubble extends THREE.Object3D {
  /**
   * options:
   *  - radius: number (default 0.06)
   *  - speed: rise speed units/sec (default 0.6)
   *  - wobble: lateral wobble amplitude (default 0.03)
   *  - envMap: optional environment map texture for reflections
   *  - maxY: y position where bubble is considered finished (default 6)
   */
  constructor(options = {}) {
    super();

    this.radius = options.radius || 0.06;
    this.speed = options.speed || 0.6;
    this.wobble = options.wobble || 0.03;
    this.maxY = (typeof options.maxY === 'number') ? options.maxY : 6;
    this.envMap = options.envMap || null;

    this._age = 0;
    this._phase = Math.random() * Math.PI * 2;
    this._basePos = new THREE.Vector3();

    // geometry + material
    const geom = new THREE.SphereGeometry(this.radius, 32, 24);

    // Use MeshPhysicalMaterial for a glass/refractive bubble look.
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: 0,
      transmission: 0.95,       // makes material refractive (glass-like)
      thickness: 0.2,           // refraction thickness
      ior: 1.03,                // index of refraction (small for air bubble)
      clearcoat: 1.0,
      clearcoatRoughness: 0.0,
      reflectivity: 0.7,
      transparent: true,
      opacity: 0.98,
      envMap: this.envMap,
      envMapIntensity: 1.0,
      side: THREE.FrontSide
    });

    // main mesh
    this.mesh = new THREE.Mesh(geom, mat);
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.add(this.mesh);

    // subtle inner highlight: a slightly smaller, very transparent white sphere
    const innerGeom = new THREE.SphereGeometry(this.radius * 0.96, 16, 12);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.05,
      depthWrite: false
    });
    this.inner = new THREE.Mesh(innerGeom, innerMat);
    this.add(this.inner);

    // record initial base position
    this._basePos.copy(this.position);

    // alive flag (false when it reached maxY)
    this.alive = true;
  }

  /**
   * Reset bubble to a given base position and optional params
   * @param {THREE.Vector3} basePos
   * @param {object} [opts] - override speed/wobble/phase/maxY if needed
   */
  reset(basePos, opts = {}) {
    this.position.copy(basePos);
    this._basePos.copy(basePos);
    this._age = 0;
    this._phase = (typeof opts.phase === 'number') ? opts.phase : Math.random() * Math.PI * 2;
    if (typeof opts.speed === 'number') this.speed = opts.speed;
    if (typeof opts.wobble === 'number') this.wobble = opts.wobble;
    if (typeof opts.maxY === 'number') this.maxY = opts.maxY;
    this.alive = true;
  }

  /**
   * Call every frame with time delta in seconds.
   * Moves the bubble upward, applies wobble and slight pulsation.
   * If bubble surpasses maxY it sets alive=false and optionally removes itself.
   * @param {number} delta - seconds since last frame
   */
  update(delta) {
    if (!this.alive) return;

    this._age += delta;

    // vertical rise
    const y = this._basePos.y + this.speed * this._age;

    // lateral wobble (sinusoidal)
    const x = this._basePos.x + Math.sin(this._age * 2.0 + this._phase) * this.wobble;
    const z = this._basePos.z + Math.cos(this._age * 1.4 + this._phase) * (this.wobble * 0.7);

    this.position.set(x, y, z);

    // gentle pulsation to mimic surface tension changes
    const scale = 1 + Math.sin(this._age * 6.0 + this._phase) * 0.02;
    this.scale.setScalar(scale);

    // rotate slowly for varying reflections
    this.rotation.y += 0.3 * delta;
    this.rotation.x += 0.15 * delta;

    // fade out near top for smoother disappearance
    const fadeStart = this.maxY - 0.8;
    if (y > fadeStart) {
      const remaining = Math.max(0, this.maxY - y);
      const t = remaining / 0.8; // 1..0
      // reduce opacity of outer material and inner highlight
      if (this.mesh.material && this.mesh.material.transparent) {
        this.mesh.material.opacity = 0.3 + 0.7 * t; // approaches 0.3 near top
      }
      this.inner.material.opacity = 0.02 * t;
    }

    // check finished
    if (y >= this.maxY) {
      this.alive = false;
      // optional: remove from parent immediately
      if (this.parent) this.parent.remove(this);
    }
  }
}

export { MyBubble };

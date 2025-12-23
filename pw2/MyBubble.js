import * as THREE from 'three';

/**
 * MyBubble: a small, slightly refractive/transparent sphere that rises and wobbles like an air bubble.
 */
class MyBubble extends THREE.Object3D {
  /**
   * options:
   *  - radius: number (default 0.06)
   *  - speed: rise speed units/sec (default 0.6)
   *  - wobble: lateral wobble amplitude (default 0.03)
   *  - envMap: optional environment map texture for reflections
   *  - maxY: y position where bubble is considered finished (default 12)
   */
  constructor(options = {}) {
    super();

    this.radius = options.radius || 0.02;
    this.speed = options.speed || 0.5;
    this.wobble = options.wobble || 0.1;
    this.maxY = (typeof options.maxY === 'number') ? options.maxY : 12;
    this.envMap = options.envMap || null;
    this.basePos = options.basePos || new THREE.Vector3(0, 0, 0);

    this._age = 0;
    this._phase = Math.random() * Math.PI * 2;
    // velocity in world units/sec applied from basePos (set by spawner)
    this.velocity = options.velocity ? options.velocity.clone() : new THREE.Vector3(0, this.speed, 0);
    // temp vec to avoid allocations during update
    this._tmp = new THREE.Vector3();

    // geometry + material
    const geom = new THREE.SphereGeometry(this.radius, 12, 8);

    // Lightweight custom shader to approximate bubble look (fresnel + optional envMap)
    // Very cheap unlit shader (marine-snow style) - minimal lighting, simple alpha falloff
    const bubbleVertexShader = `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec3 worldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vViewDir = normalize(cameraPosition - worldPos);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;

    const bubbleFragmentShader = `
      precision mediump float;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        // very cheap view-dependent brightness (not full fresnel)
        float vd = clamp(dot(N, V) * 0.5 + 0.5, 0.0, 1.0);
        // soft edge falloff based on normal facing
        float edge = pow(1.0 - vd, 1.5);
        float alpha = clamp(uOpacity * (0.4 + 0.6 * vd), 0.02, 0.95);
        vec3 col = mix(uColor, vec3(1.0), edge * 0.25);
        gl_FragColor = vec4(col, alpha);
      }
    `;

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xdfefff) },
        uOpacity: { value: 0.8 }
      },
      vertexShader: bubbleVertexShader,
      fragmentShader: bubbleFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.FrontSide
    });

    // main mesh
    this.mesh = new THREE.Mesh(geom, mat);
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.add(this.mesh);

    // subtle inner highlight: a slightly smaller, very transparent white sphere
    const innerGeom = new THREE.SphereGeometry(this.radius * 0.96, 8, 6);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.05,
      depthWrite: false
    });
    this.inner = new THREE.Mesh(innerGeom, innerMat);
    this.add(this.inner);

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
    this._age = 0;
    this._phase = (typeof opts.phase === 'number') ? opts.phase : Math.random() * Math.PI * 2;
    if (typeof opts.speed === 'number') this.speed = opts.speed;
    if (typeof opts.wobble === 'number') this.wobble = opts.wobble;
    if (typeof opts.maxY === 'number') this.maxY = opts.maxY;
    if (opts.velocity) {
      if (this.velocity) this.velocity.copy(opts.velocity);
      else this.velocity = opts.velocity.clone();
    }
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

    // Move according to initial velocity (set by spawner) and apply wobble
    const move = this._tmp;
    move.copy(this.velocity).multiplyScalar(this._age);
    const baseX = this.basePos.x + move.x;
    const baseY = this.basePos.y + move.y;
    const baseZ = this.basePos.z + move.z;

    // lateral wobble (sinusoidal) around the moved base
    const x = baseX + Math.sin(this._age * 2.0 + this._phase) * this.wobble;
    const z = baseZ + Math.cos(this._age * 1.4 + this._phase) * (this.wobble * 0.7);
    const y = baseY;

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
      // caller (e.g. MyContents) is responsible for removing dead bubbles
      // from the scene / bubbles array when alive === false.
    }
  }
}

export { MyBubble };

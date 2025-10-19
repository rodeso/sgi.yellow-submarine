import * as THREE from 'three';

/**
 * MyFish: simple triangular fish that moves in circles.
 *
 * options:
 *  - size: triangle scale (default 0.2)
 *  - color: THREE.Color or hex (default 0xff6666)
 *  - radius: orbit radius around center (default 1.0)
 *  - speed: angular speed in radians/sec (default 1.0)
 *  - center: THREE.Vector3 orbit center (default (0,0,0))
 *  - basePos: alias for center, useful when spawning (overrides center if provided)
 *  - height: vertical offset above center (default 0.2)
 *  - phase: initial angle offset (default random)
 *
 * usage:
 *   const fish = new MyFish({ size:0.15, color:0x00ffcc, radius:2, speed:0.8, basePos: new THREE.Vector3(1,0,0) });
 *   scene.add(fish);
 *   // in animation loop: fish.update(delta);
 */
class MyFish extends THREE.Object3D {
  constructor(options = {}) {
    super();
    this.type = 'MyFish';

    this.size = (typeof options.size === 'number') ? options.size : 0.2;
    this.color = options.color !== undefined ? new THREE.Color(options.color) : new THREE.Color(0xff6666);
    this.radius = (typeof options.radius === 'number') ? options.radius : 1.0;
    this.speed = (typeof options.speed === 'number') ? options.speed : 1.0;

    // support basePos for spawn API; basePos overrides center if provided
    if (options.basePos instanceof THREE.Vector3) {
      this.center = options.basePos.clone();
    } else if (options.center instanceof THREE.Vector3) {
      this.center = options.center.clone();
    } else {
      this.center = new THREE.Vector3(0, 0, 0);
    }
    this.basePos = this.center.clone(); // store for external use

    this.height = (typeof options.height === 'number') ? options.height : 0.2;
    this.phase = (typeof options.phase === 'number') ? options.phase : Math.random() * Math.PI * 2;

    this._age = 0;

    // Triangle geometry pointing +X (nose at +X)
    const positions = new Float32Array([
      0.6, 0.0, 0.0,   // nose (front)
     -0.5, 0.25, 0.0,  // top rear
     -0.5,-0.25, 0.0   // bottom rear
    ]);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.computeVertexNormals();

    // simple material
    const mat = new THREE.MeshStandardMaterial({
      color: this.color,
      metalness: 0.1,
      roughness: 0.6,
      flatShading: true,
      side: THREE.DoubleSide
    });

    this.mesh = new THREE.Mesh(geom, mat);
    // center the triangle pivot slightly toward rear so rotation looks natural
    this.mesh.geometry.translate(-0.05, 0, 0);

    // scale to requested size
    this.mesh.scale.setScalar(this.size);

    this.add(this.mesh);

    // optional small fin (a thin triangle) for visual interest
    const finGeom = new THREE.BufferGeometry();
    finGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      -0.25, 0.0, 0.01,
      -0.45, 0.12, 0.01,
      -0.45,-0.12, 0.01
    ]), 3));
    finGeom.computeVertexNormals();
    const finMat = new THREE.MeshStandardMaterial({ color: this.color.clone().multiplyScalar(0.8), flatShading: true, side: THREE.DoubleSide });
    const fin = new THREE.Mesh(finGeom, finMat);
    fin.scale.setScalar(this.size);
    this.add(fin);

    // initialize position
    this._updatePositionAndOrientation(0);
  }

  // reset or change motion parameters
  setOrbit(center, radius, speed, phase, height) {
    if (center) this.center.copy(center);
    if (typeof radius === 'number') this.radius = radius;
    if (typeof speed === 'number') this.speed = speed;
    if (typeof phase === 'number') this.phase = phase;
    if (typeof height === 'number') this.height = height;
    this.basePos = this.center.clone();
    this._age = 0;
    this._updatePositionAndOrientation(0);
  }

  // internal helper: compute pos & rotation for given age (seconds)
  _updatePositionAndOrientation(age) {
    const a = this.phase + this.speed * age;
    const x = this.center.x + this.radius * Math.cos(a);
    const z = this.center.z + this.radius * Math.sin(a);
    const y = this.center.y + this.height + Math.sin(age * 2 + this.phase) * (this.size * 0.15); // gentle bob

    this.position.set(x, y, z);

    // velocity tangent for orientation
    const vx = -this.radius * Math.sin(a) * this.speed;
    const vz =  this.radius * Math.cos(a) * this.speed;

    // compute yaw so the nose points along velocity
    const yaw = Math.atan2(vx, vz);
    this.rotation.set(0, yaw, 0);
  }

  // call each frame with delta seconds
  update(delta) {
    this._age += delta;
    this._updatePositionAndOrientation(this._age);
    // slight body pitching for liveliness
    this.rotation.x = Math.sin(this._age * 3 + this.phase) * 0.08;
    this.rotation.z = Math.cos(this._age * 1.5 + this.phase) * 0.04;
  }
}

export { MyFish };
import * as THREE from 'three';

class MyFish extends THREE.Object3D {
  constructor(options = {}) {
    super();
    this.type = 'MyFish';

    // Geometry parameters - head much shorter, height > width
    this.bodyLength = options.bodyLength ?? 0.15; // even shorter head
    this.bodyWidth  = options.bodyWidth  ?? 0.15; // narrower
    this.bodyHeight = options.bodyHeight ?? 0.25; // taller
    this.tailLength = options.tailLength ?? 0.6;  // longer tail
    this.tailWidth  = options.tailWidth  ?? 0.08; // narrow tail
    this.tailHeight = options.tailHeight ?? 0.15; // tall tail
    this.dorsalFinSize = options.dorsalFinSize ?? 0.13;
    this.bellyFinSize  = options.bellyFinSize  ?? 0.09;

    this.size = options.size ?? 0.2;
    this.color = new THREE.Color(options.color ?? 0xff6666);
    this.finColor = new THREE.Color(options.finColor ?? this.color.clone().multiplyScalar(0.8));
    this.radius = options.radius ?? 1.0;
    this.speed = options.speed ?? 1.0;

    if (options.basePos instanceof THREE.Vector3) {
      this.center = options.basePos.clone();
    } else if (options.center instanceof THREE.Vector3) {
      this.center = options.center.clone();
    } else {
      this.center = new THREE.Vector3(0, 0, 0);
    }
    this.basePos = this.center.clone();

    this.height = options.height ?? 0.2;
    this.phase = options.phase ?? Math.random() * Math.PI * 2;
    this._age = 0;


    // --- Fish Body Geometry: short pyramid head, long pyramid body, single triangle tail fin ---
    // Vertices:
    // 0: nose (front tip)
    // 1: body top
    // 2: body left
    // 3: body bottom
    // 4: body right
    // 5: tail tip (back tip)
    // 6: tail fin top
    // 7: tail fin bottom


  this.bodyHeight = options.bodyHeight ?? 0.5; // much taller
  this.bodyWidth = options.bodyWidth ?? 0.08; // much narrower

    const material = new THREE.MeshStandardMaterial({
      color: this.color,
      metalness: 0.1,
      roughness: 0.6,
      flatShading: true,
      side: THREE.DoubleSide
    });

    // Create mesh instances for LOD levels (share material)
    this.fullMesh = new THREE.Mesh(this.createFullGeometry(), material);
    this.triangleMesh = new THREE.Mesh(this.createTriangleGeometry(), material)
    // Mark children with a LOD tag for robust counting
    this.fullMesh.userData.lod = 'full';
    // Scale child meshes; do NOT scale the LOD object itself (that affects distance tests)
    this.fullMesh.scale.setScalar(this.size);

    // Build LOD and add levels. Distance threshold configurable via options.lodDistance
    this.lodDistance = options.lodDistance ?? 5;
    this.lod = new THREE.LOD();
    this.lod.addLevel(this.fullMesh, 0);
    this.lod.addLevel(this.triangleMesh, this.lodDistance);
    this.add(this.lod);

    // Convenience reference to currently visible mesh (initially full)
    this.mesh = this.fullMesh;

    // initialize position
    this._updatePositionAndOrientation(0);
  }

  // Build and return the full BufferGeometry (8 vertices)
  createFullGeometry() {
    const noseX = this.bodyLength;
    const bodyX = 0;
    const tailX = -this.bodyLength * 1.3;
    const tailFinX = tailX - this.tailLength * 0.3;
    const tailFinY = this.tailLength * 0.12;
    const positions = [
      noseX, 0, 0, // 0
      bodyX, this.bodyHeight/2, 0,   // 1: top (Y up)
      bodyX, 0, -this.bodyWidth/2,   // 2: left (Z back)
      bodyX, -this.bodyHeight/2, 0,  // 3: bottom (Y down)
      bodyX, 0, this.bodyWidth/2,    // 4: right (Z front)
      tailX, 0, 0,                   // 5
      tailFinX,  tailFinY, 0,        // 6: upper
      tailFinX, -tailFinY, 0         // 7: lower
    ];
    const indices = [
      0,1,4, // nose, top, right
      0,4,3, // nose, right, bottom
      0,3,2, // nose, bottom, left
      0,2,1, // nose, left, top
      1,5,4, // top, tail, right
      4,5,3, // right, tail, bottom
      3,5,2, // bottom, tail, left
      2,5,1, // left, tail, top
      5,6,7  // tail fin
    ];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  createTriangleGeometry() {
    const noseX = this.bodyLength/ 5;
    const tailX = (-this.bodyLength * 1.3) / 5;
    const positions = [
      noseX, 0, 0,                    // 0: nose (front tip)
      tailX, this.bodyHeight/10, 0,    // 1: top left (tail top)
      tailX, -this.bodyHeight/10, 0    // 2: bottom left (tail bottom)
    ];
    const indices = [0, 1, 2];
    
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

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


  _updatePositionAndOrientation(age) {
    var a = this.phase + this.speed * age;
    var x = this.center.x + this.radius * Math.cos(a);
    var z = this.center.z + this.radius * Math.sin(a);
    var y = this.center.y + this.height + Math.sin(age * 2 + this.phase) * (this.size * 0.15);

    this.position.set(x, y, z);

    var vx = -this.radius * Math.sin(a) * this.speed;
    var vz =  this.radius * Math.cos(a) * this.speed;
    var yaw = Math.atan2(vx, vz);
    this.rotation.set(0, yaw, 0);
  }

  update(delta) {
    // Animation and LOD update (only if not paused)
    if (!this.app || !this.app.timePaused) {
      // Animation is disabled (forbidden). We keep LOD switching active.
      this._age += delta;
      // Do NOT update position/orientation or fin animations.
      // Only update LOD levels so low/high poly meshes swap correctly with camera distance.
      if (this.app && this.app.camera && this.lod) {
        this.lod.update(this.app.camera);
        const visible = this.lod.children.find(c => c.visible);
        if (visible) {
          this.mesh = visible;
          this.lod.children.forEach(c => c.userData._active = (c === visible));
        }
      }
    }
    // Fins can be animated here later
  }
}

export { MyFish };
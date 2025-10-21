import * as THREE from 'three';

/**
 * MyFish: customizable fish with 4-sided pyramid head, long 4-sided pyramid tail, and animated fins.
 *
 * options:
 *  - bodyLength: main body length (default 0.15)
 *  - bodyWidth: body width (default 0.15)
 *  - bodyHeight: body height (default 0.25)
 *  - tailLength: tail length (default 0.6)
 *  - tailWidth: tail base width (default 0.08)
 *  - tailHeight: tail base height (default 0.15)
 *  - color: body color (default 0xff6666)
 *  - finColor: fin color (default: body color * 0.8)
 *  - dorsalFinSize: dorsal fin size (default 0.13)
 *  - bellyFinSize: belly fin size (default 0.09)
 *  - ...orbit options as before...
 */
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

    // --- Fish Body Geometry (4-sided pyramid head + 4-sided long pyramid tail) ---
    // Diamond cross-section: top vertex, left vertex, bottom vertex, right vertex
    // Head pyramid: nose tip + 4 diamond vertices at body base
    // Tail pyramid: 4 diamond vertices at body base + tail tip
    
    const nose = [this.bodyLength/2, 0, 0]; // 0: nose tip (front)
    
    // Diamond base at body junction (where head meets tail)
    const baseTop    = [-this.bodyLength/2, 0, this.bodyHeight/2];   // 1: top vertex
    const baseLeft   = [-this.bodyLength/2, -this.bodyWidth/2, 0];   // 2: left vertex
    const baseBottom = [-this.bodyLength/2, 0, -this.bodyHeight/2];  // 3: bottom vertex
    const baseRight  = [-this.bodyLength/2, this.bodyWidth/2, 0];    // 4: right vertex
    
    const tailTip = [-this.bodyLength/2 - this.tailLength, 0, 0]; // 5: tail tip (back)

    // Vertices array
    const vertices = [
      ...nose,        // 0
      ...baseTop,     // 1
      ...baseLeft,    // 2
      ...baseBottom,  // 3
      ...baseRight,   // 4
      ...tailTip,     // 5
    ];

    // Faces: triangles (indices)
    // Each pyramid side is a triangle
    const indices = [
      // Head pyramid (4 sides connecting nose to diamond base)
      0,1,4, // top-right face
      0,4,3, // bottom-right face
      0,3,2, // bottom-left face
      0,2,1, // top-left face
      
      // Tail pyramid (4 sides connecting diamond base to tail tip)
      1,5,4, // top-right face
      4,5,3, // bottom-right face
      3,5,2, // bottom-left face
      2,5,1, // top-left face
    ];

    this.rotateX(Math.PI / 2); // face forward along -Z

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices), 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: this.color,
      metalness: 0.1,
      roughness: 0.6,
      flatShading: true,
      side: THREE.DoubleSide
    });

    this.mesh = new THREE.Mesh(geom, mat);
    this.mesh.scale.setScalar(this.size);
    this.add(this.mesh);

    // --- Dorsal Fin (top fin) ---
    const dorsalFinGeom = new THREE.BufferGeometry();
    dorsalFinGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      -this.bodyLength/4, 0, this.bodyHeight/2, // base
      -this.bodyLength/4 - this.dorsalFinSize/2, 0, this.bodyHeight/2 + this.dorsalFinSize, // tip left
      -this.bodyLength/4 + this.dorsalFinSize/2, 0, this.bodyHeight/2 + this.dorsalFinSize, // tip right
    ]), 3));
    dorsalFinGeom.setIndex([0,1,2]);
    dorsalFinGeom.computeVertexNormals();
    const dorsalFinMat = new THREE.MeshStandardMaterial({ color: this.finColor, flatShading: true, side: THREE.DoubleSide });
    this.dorsalFin = new THREE.Mesh(dorsalFinGeom, dorsalFinMat);
    this.dorsalFin.scale.setScalar(this.size);
    this.add(this.dorsalFin);

    // --- Belly Fins (left/right) ---
    const bellyFinGeom = new THREE.BufferGeometry();
    bellyFinGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      -this.bodyLength/4, -this.bodyWidth/2, 0, // base at left vertex
      -this.bodyLength/4 - this.bellyFinSize/2, -this.bodyWidth/2 - this.bellyFinSize, 0, // tip back
      -this.bodyLength/4 + this.bellyFinSize/2, -this.bodyWidth/2 - this.bellyFinSize, 0, // tip front
    ]), 3));
    bellyFinGeom.setIndex([0,1,2]);
    bellyFinGeom.computeVertexNormals();
    const bellyFinMat = new THREE.MeshStandardMaterial({ color: this.finColor, flatShading: true, side: THREE.DoubleSide });
    this.bellyFinL = new THREE.Mesh(bellyFinGeom, bellyFinMat);
    this.bellyFinL.scale.setScalar(this.size);
    this.add(this.bellyFinL);

    // Mirror for right belly fin
    this.bellyFinR = this.bellyFinL.clone();
    this.bellyFinR.position.y = this.bodyWidth * this.size; // mirror to right side
    this.add(this.bellyFinR);

    // initialize position
    this._updatePositionAndOrientation(0);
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
    const a = this.phase + this.speed * age;
    const x = this.center.x + this.radius * Math.cos(a);
    const z = this.center.z + this.radius * Math.sin(a);
    const y = this.center.y + this.height + Math.sin(age * 2 + this.phase) * (this.size * 0.15);

    this.position.set(x, y, z);

    const vx = -this.radius * Math.sin(a) * this.speed;
    const vz =  this.radius * Math.cos(a) * this.speed;
    const yaw = Math.atan2(vx, vz);
    this.rotation.set(0, yaw, 0);
  }

  update(delta) {
    this._age += delta;
    this._updatePositionAndOrientation(this._age);
    this.rotation.x = Math.sin(this._age * 3 + this.phase) * 0.08;
    this.rotation.z = Math.cos(this._age * 1.5 + this.phase) * 0.04;
    // Fins can be animated here later
  }
}

export { MyFish };
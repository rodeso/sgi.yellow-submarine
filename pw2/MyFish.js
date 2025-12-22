import * as THREE from 'three';
import { MeshBVH } from '../lib/three-mesh-bvh/index.module.js';
import { FishShader } from './shaders/FishShader.js';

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

    // Basic kinematic state for steering-based motion
    this.velocity = new THREE.Vector3();
    // Tunable movement parameters (can be tweaked from outside if needed)
    this.maxSpeed = options.maxSpeed ?? 1.5;      // units per second
    this.maxForce = options.maxForce ?? 3.0;      // max steering force / acceleration
    this.pathFollowStrength = options.pathFollowStrength ?? 1.0; // weight of path steering

    // Path / keyframe animation
    // path: array of { pos: THREE.Vector3, t: timeInSeconds }
    this.path = null;
    this._pathTime = 0;
    this._pathDuration = 0;
    this.loopPath = true;
    // if true, fish will orient to follow path direction
    this.followPathOrientation = true;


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

    this.bodyHeight = options.bodyHeight ?? 0.5;
    this.bodyWidth = options.bodyWidth ?? 0.08; 

    // use provided shared scales texture when available, otherwise create/load a shared one
    let scalesTex = options.scalesTexture || MyFish._sharedScales || null;
    if (!scalesTex) {
      try {
        const texLoader = new THREE.TextureLoader();
        MyFish._sharedScales = texLoader.load('textures/scales.png');
        if (MyFish._sharedScales) {
          MyFish._sharedScales.wrapS = THREE.RepeatWrapping;
          MyFish._sharedScales.wrapT = THREE.RepeatWrapping;
          MyFish._sharedScales.repeat.set(2, 1);
        }
        scalesTex = MyFish._sharedScales;
      } catch (e) {
        scalesTex = null;
      }
    }

    // Create unique materials for this fish instance (each fish gets unique seed)
    const shader = FishShader;
    const fishSeed = Math.random() * 100.0; // Unique seed per fish
    
    // Choose a highly-different palette per group (or randomized per fish)
    const PALETTES = [
      [new THREE.Color(0.95,0.12,0.12), new THREE.Color(1.0,0.62,0.12)], // red -> orange
      [new THREE.Color(0.12,0.62,0.95), new THREE.Color(0.22,0.95,0.62)], // blue -> aqua
      [new THREE.Color(0.82,0.18,0.84), new THREE.Color(0.18,0.84,0.72)], // magenta -> teal
      [new THREE.Color(0.98,0.95,0.14), new THREE.Color(0.38,0.12,0.72)], // yellow -> purple
      [new THREE.Color(0.10,0.80,0.80), new THREE.Color(0.95,0.30,0.65)], // cyan -> pink
      [new THREE.Color(0.05,0.35,0.95), new THREE.Color(0.95,0.83,0.20)]  // deep blue -> gold
    ];
    let paletteIndex = Math.floor(fishSeed) % PALETTES.length;
    if (typeof options.group === 'number') paletteIndex = options.group % PALETTES.length;
    const basePalette = PALETTES[paletteIndex];
    // allow slight per-fish variation by mixing with the fish color
    const paletteA = basePalette[0].clone().lerp(this.color, 0.15);
    const paletteB = basePalette[1].clone().lerp(this.color, 0.05);
    const skinnedMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        map: { value: scalesTex },
        noiseScale: { value: 3.0 },
        noiseStrength: { value: 1.0 }, // more visible noise
        noiseSeed: { value: fishSeed },
        paletteA: { value: paletteA },
        paletteB: { value: paletteB },
        colorMix: { value: 0.85 }
      },
      vertexShader: shader.vertexShader,
      fragmentShader: shader.fragmentShader,
      side: THREE.DoubleSide,
      transparent: false
    });

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        map: { value: scalesTex },
        noiseScale: { value: 3.0 },
        noiseStrength: { value: 1.0 }, // more visible noise
        noiseSeed: { value: fishSeed },
        paletteA: { value: paletteA.clone().multiplyScalar(0.95) },
        paletteB: { value: paletteB.clone() },
        colorMix: { value: 0.7 }
      },
      vertexShader: shader.vertexShader,
      fragmentShader: shader.fragmentShader,
      side: THREE.DoubleSide,
      transparent: false
    });
    
    // Store materials on this instance for updates
    this._skinnedMat = skinnedMat;
    this._staticMat = material;

  // Create mesh instances for LOD levels (share material)
  // For the full mesh we create a skinned mesh so the tail can animate via bones.
  const fullGeom = this.createFullGeometry(this.color);
  // build BVH for the geometry so raycasts can be accelerated
  try {
    fullGeom.boundsTree = new MeshBVH(fullGeom);
  } catch (e) {
    // fail silently if BVH not available in this environment
  }
  // Build skin attributes for fullGeom: use 4 bones along the body->tail axis
  const posAttr = fullGeom.attributes.position;
  const skinIndices = [];
  const skinWeights = [];
  // find extents to place bones and compute weights
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  }
  const boneCount = 4;
  // Create bone X positions linearly between head (maxX) and tail (minX)
  const boneXs = [];
  for (let b = 0; b < boneCount; b++) {
    const t = b / (boneCount - 1);
    boneXs.push(THREE.MathUtils.lerp(maxX, minX, t));
  }

  // For each vertex compute which two bones it lies between and set weights accordingly
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    // normalized along length 0..1 (0=head, 1=tail)
    const norm = THREE.MathUtils.clamp((maxX - x) / (maxX - minX || 1e-6), 0, 1);
    const floatIndex = norm * (boneCount - 1);
    const i0 = Math.floor(floatIndex);
    const i1 = Math.min(i0 + 1, boneCount - 1);
    const frac = floatIndex - i0;
    // push four indices and weights (zero-fill remaining)
    skinIndices.push(i0, i1, 0, 0);
    skinWeights.push(1 - frac, frac, 0, 0);
  }
  fullGeom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  fullGeom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  // Skinned material (already initialized as shared)
  // const skinnedMat = material.clone();
  // skinnedMat.skinning = true;

  // Create bones chain positioned along boneXs. Bones are set with relative offsets.
  const bones = [];
  for (let b = 0; b < boneCount; b++) bones.push(new THREE.Bone());
  // set positions: first bone at boneXs[0], others at offset from previous
  bones[0].position.set(boneXs[0], 0, 0);
  for (let b = 1; b < boneCount; b++) {
    const dx = boneXs[b] - boneXs[b - 1];
    bones[b].position.set(dx, 0, 0);
    bones[b - 1].add(bones[b]);
  }

  const skeleton = new THREE.Skeleton(bones);
  const skinned = new THREE.SkinnedMesh(fullGeom, skinnedMat);
  skinned.add(bones[0]);
  skinned.bind(skeleton);
  this._fullMesh = skinned;
  // Optional skeleton helper (useful for debugging)
  this._skeletonHelper = null;

  this._lowMesh = new THREE.Mesh(this.createLowPolyGeometry(this.color), material);
  // also build BVH for low poly geometry
  try {
    this._lowMesh.geometry.boundsTree = new MeshBVH(this._lowMesh.geometry);
  } catch (e) {
    // ignore
  }
  // Mark children with a LOD tag for robust counting
  this._fullMesh.userData.lod = 'full';
  this._lowMesh.userData.lod = 'low';
  // Scale child meshes; do NOT scale the LOD object itself (that affects distance tests)
  this._fullMesh.scale.setScalar(this.size);
  this._lowMesh.scale.setScalar(this.size);

  // Build LOD and add levels. Distance threshold configurable via options.lodDistance
  this.lodDistance = options.lodDistance ?? 5;
  this.lod = new THREE.LOD();
  this.lod.addLevel(this._fullMesh, 0);
  this.lod.addLevel(this._lowMesh, 5);
  this.add(this.lod);

  // Convenience reference to currently visible mesh (initially full)
  this.mesh = this._fullMesh;


    // initialize position from provided basePos (if any); fish will not animate position automatically
    this.position.copy(this.basePos);
  }

  // Build and return a low-poly BufferGeometry (6 vertices)
  createLowPolyGeometry(color) {
    const noseX = this.bodyLength;
    const tailX = -this.bodyLength * 1.3;
    const tailFinX = tailX - this.tailLength * 0.3;
    const tailFinY = this.tailLength * 0.12;
    const positions = [
      noseX, 0, 0,    // 0: nose
      tailX, 0, 0,    // 1: tail
      0, this.bodyHeight/2, 0,     // 2: top
      0, -this.bodyHeight/2, 0,    // 3: bottom
      tailFinX, tailFinY, 0,       // 4: fin top
      tailFinX, -tailFinY, 0       // 5: fin bottom
    ];
    const indices = [
      0,2,1, // nose, top, tail
      0,1,3, // nose, tail, bottom
      1,4,5  // tail, fin top, fin bottom
    ];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);

    // Add vertex colors if provided
    if (color) {
        const colors = [];
        const r = color.r, g = color.g, b = color.b;
        for (let i = 0; i < positions.length / 3; i++) {
            colors.push(r, g, b);
        }
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    }

    // compute simple planar UVs based on X/Z extents
    try {
      const pos = positions;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], z = pos[i + 2];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
      const dx = (maxX - minX) || 1.0;
      const dz = (maxZ - minZ) || 1.0;
      const uvs = [];
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], z = pos[i + 2];
        uvs.push((x - minX) / dx, (z - minZ) / dz);
      }
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    } catch (e) {}
    geometry.computeVertexNormals();
    return geometry;
  }

  // Build and return the full BufferGeometry (8 vertices)
  createFullGeometry(color) {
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

    // Add vertex colors if provided
    if (color) {
        const colors = [];
        const r = color.r, g = color.g, b = color.b;
        for (let i = 0; i < positions.length / 3; i++) {
            colors.push(r, g, b);
        }
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    }

    // compute simple planar UVs based on X/Z extents so scales texture maps reasonably
    try {
      const pos = positions;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], z = pos[i + 2];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
      const dx = (maxX - minX) || 1.0;
      const dz = (maxZ - minZ) || 1.0;
      const uvs = [];
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], z = pos[i + 2];
        uvs.push((x - minX) / dx, (z - minZ) / dz);
      }
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    } catch (e) {}
    geometry.computeVertexNormals();
    return geometry;
  }

  setOrbit(center, radius, speed, phase, height) {
    // Store parameters but do NOT animate or move the fish automatically.
    if (center) this.center.copy(center);
    if (typeof radius === 'number') this.radius = radius;
    if (typeof speed === 'number') this.speed = speed;
    if (typeof phase === 'number') this.phase = phase;
    if (typeof height === 'number') this.height = height;
    this.basePos = this.center.clone();
    this._age = 0;
  }


  // Position/orbit code removed: this fish implementation only performs body/tail sway.

  // Set a keyframe path. keyframes = [{ pos: Vector3, t: timeSec }, ...]
  // options: { loop: boolean, followOrientation: boolean }
  setPath(keyframes, options = {}) {
    if (!Array.isArray(keyframes) || keyframes.length < 2) {
      console.warn('setPath requires an array of at least 2 keyframes');
      return;
    }
    // Clone positions to avoid accidental external mutation
    this.path = keyframes.map(k => ({ pos: k.pos.clone(), t: k.t }));
    // normalize times so first keyframe is at t=0
    const t0 = this.path[0].t || 0;
    for (let i = 0; i < this.path.length; i++) this.path[i].t = this.path[i].t - t0;
    // if looping, ensure the path wraps smoothly: add an extra keyframe that equals the first
    // but delayed by one average-segment duration so interpolation across the loop is gradual
    if (this.loopPath && this.path.length >= 2) {
      const n = this.path.length;
      let totalSeg = 0;
      for (let i = 0; i < n - 1; i++) totalSeg += (this.path[i + 1].t - this.path[i].t);
      const avgSeg = totalSeg / Math.max(1, n - 1);
      const firstPos = this.path[0].pos;
      const lastPos = this.path[n - 1].pos;
      // append extra keyframe equal to first only if last and first are not very close
      if (firstPos.distanceTo(lastPos) > 0.0001) {
        this.path.push({ pos: firstPos.clone(), t: this.path[n - 1].t + avgSeg });
      }
    }
  this._pathTime = 0;
    this.loopPath = options.loop !== undefined ? options.loop : true;
    this.followPathOrientation = options.followOrientation !== undefined ? options.followOrientation : true;
    // compute duration
    this._pathDuration = this.path[this.path.length - 1].t;
      if (this._pathDuration <= 0) this._pathDuration = 1.0;
      // compute and store per-fish offset so each fish follows the same path but displaced
      // relative to the path origin when the path is assigned. Accept an explicit offset
      // via options.offset (preferred) or compute it from current position.
      if (options.offset instanceof THREE.Vector3) {
        this._pathOffset = options.offset.clone();
      } else {
        this._pathOffset = this.position.clone().sub(this.path[0].pos);
      }
      // ensure position aligns to path + offset (keeps current world placement)
      this.position.copy(this.path[0].pos).add(this._pathOffset);
      // reset velocity so the fish starts following the path smoothly from here
      this.velocity.set(0, 0, 0);
  }

  // sample path at time t (clamped) and return { pos, tangent }
  _samplePath(t) {
    if (!this.path || this.path.length === 0) return null;
    // wrap or clamp
    if (this.loopPath) {
      t = t % this._pathDuration;
      if (t < 0) t += this._pathDuration;
    } else {
      t = Math.max(0, Math.min(this._pathDuration, t));
    }
    // find segment index i so t in [path[i].t, path[i+1].t]
    let i = 0;
    while (i < this.path.length - 1 && t > this.path[i + 1].t) i++;
    const a = this.path[i];
    const b = this.path[Math.min(i + 1, this.path.length - 1)];
    const segDur = Math.max(1e-6, b.t - a.t);
    const alpha = (t - a.t) / segDur;

    // Catmull-Rom interpolation using four control points p0,p1,p2,p3 and local alpha
    const n = this.path.length;
    // helper to get index with wrapping for looped paths
    const idx = (k) => {
      if (this.loopPath) return (k + n) % n;
      return Math.max(0, Math.min(n - 1, k));
    };
    const p1 = this.path[idx(i)].pos;
    const p2 = this.path[idx(i + 1)].pos;
    const p0 = this.path[idx(i - 1)].pos;
    const p3 = this.path[idx(i + 2)].pos;

    // Catmull-Rom position (vector) using standard formula
    const t2 = alpha * alpha;
    const t3 = t2 * alpha;
    // coeffs multiplied by 0.5 as per standard Catmull-Rom
    // position = 0.5 * ( (2*p1) + (-p0 + p2)*t + (2*p0 -5*p1 +4*p2 - p3)*t^2 + (-p0 +3*p1 -3*p2 + p3)*t^3 )
    const term1 = new THREE.Vector3().copy(p1).multiplyScalar(2);
    const term2 = new THREE.Vector3().copy(p2).sub(p0).multiplyScalar(alpha);
    const term3 = new THREE.Vector3().copy(p0).multiplyScalar(2).sub(new THREE.Vector3().copy(p1).multiplyScalar(5)).add(new THREE.Vector3().copy(p2).multiplyScalar(4)).sub(p3).multiplyScalar(t2);
    const term4 = new THREE.Vector3().copy(p1).multiplyScalar(3).sub(new THREE.Vector3().copy(p2).multiplyScalar(3)).add(new THREE.Vector3().copy(p3)).sub(p0).multiplyScalar(t3);
    const pos = new THREE.Vector3();
    pos.add(term1).add(term2).add(term3).add(term4).multiplyScalar(0.5);

    // tangent = derivative of the Catmull-Rom curve at alpha
    // derivative formula (without 0.5):
    // d/dt = (-p0 + p2) + 2*(2*p0 -5*p1 +4*p2 - p3)*t + 3*(-p0 +3*p1 -3*p2 + p3)*t^2
    const d1 = new THREE.Vector3().copy(p2).sub(p0);
    const d2 = new THREE.Vector3().copy(p0).multiplyScalar(2).sub(new THREE.Vector3().copy(p1).multiplyScalar(5)).add(new THREE.Vector3().copy(p2).multiplyScalar(4)).sub(p3).multiplyScalar(2 * alpha);
    const d3 = new THREE.Vector3().copy(p1).multiplyScalar(3).sub(new THREE.Vector3().copy(p2).multiplyScalar(3)).add(new THREE.Vector3().copy(p3)).sub(p0).multiplyScalar(3 * t2);
    const tangent = new THREE.Vector3().add(d1).add(d2).add(d3).multiplyScalar(0.5).normalize();

    return { pos, tangent };
  }

  update(delta) {
    // Update shader time uniform for this fish's materials
    if (this._skinnedMat && this._skinnedMat.uniforms) {
      this._skinnedMat.uniforms.uTime.value += delta;
    }
    if (this._staticMat && this._staticMat.uniforms) {
      this._staticMat.uniforms.uTime.value += delta;
    }
    
    // Animation and LOD update (only if not paused)
    if (!this.app || !this.app.timePaused) {
      this._age += delta;

      // follow path if present using a steering / velocity model so it can
      // later be blended with flocking or other behaviors
      let sample = null;
      if (this.path && this._pathDuration > 0) {
        this._pathTime += delta;
        sample = this._samplePath(this._pathTime);
        if (sample) {
          const offset = this._pathOffset ? this._pathOffset : new THREE.Vector3(0, 0, 0);
          const desiredPos = sample.pos.clone().add(offset);
          const toTarget = desiredPos.sub(this.position);
          const dist = toTarget.length();

          if (dist > 1e-4) {
            // basic "arrive" behavior: slow down when close to target
            const desiredSpeed = this.maxSpeed * this.pathFollowStrength;
            const desiredVel = toTarget.multiplyScalar(1 / dist).multiplyScalar(desiredSpeed);
            const steer = desiredVel.sub(this.velocity);
            // clamp steering force
            const maxForce = this.maxForce;
            const steerLen = steer.length();
            if (steerLen > maxForce) steer.multiplyScalar(maxForce / (steerLen || 1));
            // apply acceleration
            this.velocity.addScaledVector(steer, delta);
          }
        }
      }

      // Integrate velocity and clamp to max speed
      const speed = this.velocity.length();
      if (speed > this.maxSpeed) {
        this.velocity.multiplyScalar(this.maxSpeed / speed);
      }
      this.position.addScaledVector(this.velocity, delta);

      // Update orientation: prefer velocity direction, fallback to path tangent
      let forward = null;
      if (this.velocity.lengthSq() > 1e-4) {
        forward = this.velocity.clone().normalize();
      } else if (sample && sample.tangent.lengthSq() > 1e-6) {
        forward = sample.tangent.clone().normalize();
      }

      if (this.followPathOrientation && forward) {
        const xAxis = forward;
        const worldUp = new THREE.Vector3(0, 1, 0);
        const proj = worldUp.clone().sub(xAxis.clone().multiplyScalar(worldUp.dot(xAxis)));
        let yAxis = proj.clone();
        if (yAxis.lengthSq() < 1e-6) {
          yAxis = new THREE.Vector3(0, 0, 1).sub(xAxis.clone().multiplyScalar(new THREE.Vector3(0, 0, 1).dot(xAxis)));
        }
        yAxis.normalize();
        const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();
        const m = new THREE.Matrix4();
        m.makeBasis(xAxis, yAxis, zAxis);
        this.quaternion.setFromRotationMatrix(m);
      }

      // animate tail bone if skinned mesh present
      if (this._fullMesh && this._fullMesh.isSkinnedMesh) {
        const skeleton = this._fullMesh.skeleton;
        if (skeleton && skeleton.bones && skeleton.bones.length > 1) {
          // traveling wave parameters
          const freq = 4.5 * this.speed;
          const baseAmp = 0.6 * this.speed; // base amplitude
          const phaseOffset = 0.9; // phase offset per bone so wave moves backward
          // animate each bone except the head (index 0)
          for (let bi = 1; bi < skeleton.bones.length; bi++) {
            const bone = skeleton.bones[bi];
            const falloff = bi / (skeleton.bones.length - 1); // 0..1 toward tail
            const angle = Math.sin(this._age * freq + this.phase - bi * phaseOffset) * baseAmp * falloff;
            bone.rotation.y = angle;
          }
          // update bone matrices
          skeleton.bones.forEach(b => b.updateMatrixWorld(true));
          this._fullMesh.updateMatrixWorld(true);
        }
      }

      // update LOD switching
      if (this.app && this.app.camera && this.lod) {
        this.lod.update(this.app.camera);
        const visible = this.lod.children.find(c => c.visible);
        if (visible) {
          this.mesh = visible;
          this.lod.children.forEach(c => c.userData._active = (c === visible));
        }
      }
    }
  }
}

export { MyFish };
import * as THREE from 'three';

class MyStarfish extends THREE.Mesh {
  constructor(options = {}) {
    const arms = options.arms || 5;
    const outerRadius = options.radius || 0.6;
    const innerRadius = (options.innerRadius !== undefined) ? options.innerRadius : outerRadius * 0.45;
    const thickness = (options.thickness !== undefined) ? options.thickness : 0.04;
    const detail = options.detail || 12; // curveSegments (higher -> more tessellation)

    // build 2D star shape
    const shape = new THREE.Shape();
    const pts = [];
    for (let i = 0; i < arms * 2; i++) {
      const a = (i / (arms * 2)) * Math.PI * 2;
      const r = (i % 2 === 0) ? outerRadius : innerRadius;
      pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
    if (pts.length > 0) {
      shape.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i].x, pts[i].y);
      shape.closePath();
    }

    // extrude with subdivisions (acts like tessellation)
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: false,
      steps: Math.max(1, Math.floor(detail / 2)),
      curveSegments: Math.max(3, detail)
    });

    // center geometry around origin and pivot in middle
    geom.computeBoundingBox();
    const bb = geom.boundingBox;
    const offsetX = (bb.min.x + bb.max.x) / 2;
    const offsetY = (bb.min.y + bb.max.y) / 2;
    geom.translate(-offsetX, -offsetY, -thickness / 2);
    geom.computeVertexNormals();

    // custom radial UVs so coral texture repeats 5 times around the star
    const posAttr = geom.getAttribute('position');
    const normalAttr = geom.getAttribute('normal');
    const uvArr = new Float32Array(posAttr.count * 2);
    const armsCount = arms;
    const sectorSpan = (Math.PI * 2) / armsCount;
    const invOuter = 1 / outerRadius;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      const nz = normalAttr ? normalAttr.getZ(i) : 1;
      let angle = Math.atan2(y, x); // -PI..PI
      if (angle < 0) angle += Math.PI * 2; // 0..2PI
      // assign each arm a wedge so the texture stays upright per arm
      const sector = Math.floor(angle / sectorSpan);
      const localAngle = angle - sector * sectorSpan; // 0..sectorSpan
      let u = localAngle / sectorSpan; // 0..1 inside the arm wedge
      // push away from exact seam to reduce visible line
      u = Math.min(0.999, Math.max(0.001, u));

      const r = Math.sqrt(x * x + y * y) * invOuter;
      const isCap = Math.abs(nz) > 0.5;
      let v;
      if (isCap) {
        // pure polar mapping for top/bottom caps
        v = THREE.MathUtils.clamp(r, 0, 1);
      } else {
        // side walls: cylindrical mapping along depth
        v = THREE.MathUtils.clamp((z / thickness) + 0.5, 0, 1);
      }

      uvArr[i * 2 + 0] = u;
      uvArr[i * 2 + 1] = v;
    }
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));

    // material (will be replaced/updated by caller if needed)
    const mat = new THREE.MeshStandardMaterial({ color: 0xffaa66, metalness: 0.05, roughness: 0.85, side: THREE.DoubleSide });

    super(geom, mat);

    this.type = 'MyStarfish';
    this.userData = this.userData || {};
    this.userData.arms = arms;
    this.userData.radius = outerRadius;

    // allow external texture assignment via options.texture
    if (options.texture) {
      try {
        this.material.map = options.texture;
        this.material.map.wrapS = THREE.RepeatWrapping;
        this.material.map.wrapT = THREE.RepeatWrapping;
        // UVs already repeat radially; keep a light extra repeat to emphasize the pattern
        this.material.map.repeat.set(1, 1);
        this.material.needsUpdate = true;
      } catch (e) {}
    }

    // small wobble animation state
    this._age = 0;
  }

  update(delta) {
    this._age += delta || 0.016;
    // subtle breathing scale
    const s = 1 + Math.sin(this._age * 1.2) * 0.02;
    this.scale.setScalar(s);
    this.rotation.z += 0.002;
  }
}

export { MyStarfish };

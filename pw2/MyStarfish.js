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
    
    // Merge geometry is already complete - ExtrudeGeometry creates one unified mesh
    // Let Three.js handle UVs for planar projection
    // We'll override with simple planar UVs for better texture mapping
    const posAttr = geom.getAttribute('position');
    const uvArr = new Float32Array(posAttr.count * 2);
    
    // Find bounding box for UV normalization
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    
    const rangeX = maxX - minX;
    const rangeY = maxY - minY;
    
    // Simple planar UV projection (top-down view)
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      
      // Normalize X and Y to 0-1 range for UVs
      const u = (x - minX) / rangeX;
      const v = (y - minY) / rangeY;
      
      uvArr[i * 2 + 0] = u;
      uvArr[i * 2 + 1] = v;
    }
    
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));

    // Create material with coral texture - using MeshBasicMaterial for static appearance
    // Random color tint for variety
    const hue = Math.random(); // 0-1 for full color spectrum
    const saturation = 0.3 + Math.random() * 0.4; // 0.3-0.7
    const lightness = 0.5 + Math.random() * 0.2; // 0.5-0.7
    const color = new THREE.Color().setHSL(hue, saturation, lightness);
    
    const mat = new THREE.MeshBasicMaterial({
      color: color,
      map: options.texture || null,
      side: THREE.DoubleSide
    });

    // Configure texture if provided
    if (options.texture) {
      options.texture.wrapS = THREE.RepeatWrapping;
      options.texture.wrapT = THREE.RepeatWrapping;
      options.texture.repeat.set(1, 1);
    }

    super(geom, mat);

    this.type = 'MyStarfish';
    this.userData = this.userData || {};
    this.userData.arms = arms;
    this.userData.radius = outerRadius;

    // small wobble animation state
    this._age = 0;
  }

  update(delta) {
  }
}

export { MyStarfish };

// MyCoral.js
import * as THREE from 'three';

export class MyCoral extends THREE.Group {
    /**
     * Accepts either:
     *   new MyCoral(5)
     * or
     *   new MyCoral({ size:0.5, complexity:6, color:0xff8866 })
     */
    constructor(opts = {}) {
        super();

        // normalize arguments
        if (typeof opts === 'number') {
            opts = { complexity: opts };
        }

        this._age = 0;

        const {
            size = 5.0,
            complexity = 5,
            color = 0xff8866
        } = opts;

        // optional texture passed via options
        if (opts.texture) this.userData.texture = opts.texture;

        // store public properties if needed later
        this.userData.size = size;
        this.userData.complexity = complexity;
        this.userData.color = color;

        this.lod = new THREE.LOD();
        this.lod.addLevel(this.buildCoralMesh(complexity,size, color), 0);
        this.lod.addLevel(this.buildCoralMesh(Math.max(complexity-2, 2),size, color), 10);
        this.lod.addLevel(this.buildCylinderMesh(size, color), 15)
        this.add(this.lod);

        // Small uniform scale so MyContents' additional scaling still works
        // (the original representation used group.scale.setScalar(0.4))
        // We keep it near 1 and let MyContents apply its own scale.
    }

    chooseNextRule(options) {
        const total = options.reduce((sum, o) => sum + o.prob, 0);
        let r = Math.random() * total;
        for (const o of options) {
            r -= o.prob;
            if (r <= 0) return o.rule;
        }
        return options[options.length - 1].rule;
    }

    buildCoralMesh(iterations, globalSize, hexColor) {
        // Adapted L-system turtle-to-instanced-mesh pipeline from your original code,
        // but wrapped to create a THREE.Group which can be added directly.

        // Parameters (tweakable)
        const baseAngle = 25 * THREE.MathUtils.DEG2RAD;
        const variableAngle = 12 * THREE.MathUtils.DEG2RAD;
        const lengthFactor = 0.80;
        const BASE_RADIUS = 0.4 * globalSize;
        const thicknessFactor = 0.6;
        const MIN_BRANCH_LENGTH = 0.035 * globalSize;

        // Rules (same style as before)
        const rules = {
            'X': 'F&[+X]F[-X]^X',
            'F': 'FF'
        };

        const stochasticRules = {
            'X': [
                { prob: 0.05, rule: 'F[-X]^X' },
                { prob: 0.15, rule: 'F[+X][-X]&X' },
                { prob: 0.05, rule: '+F[+X][&X]^X' },
                { prob: 0.15, rule: '[+X][-X]' },
                { prob: 0.20, rule: '[-X][+X]X' },
                { prob: 0.10, rule: '^X' },
                { prob: 0.10, rule: '&X' },
                { prob: 0.15, rule: '[+X]FX' },
                { prob: 0.025, rule: '&F' },
                { prob: 0.025, rule: '^F' }
            ],
            'F': [
                { prob: 0.95, rule: 'F' },
                { prob: 0.05, rule: 'FF' }
            ]
        };

        // Expand L-system
        let current = 'X';
        for (let it = 0; it < Math.max(1, iterations); it++) {
            let next = '';
            for (const ch of current) {
                if (stochasticRules[ch]) next += this.chooseNextRule(stochasticRules[ch]);
                else if (rules[ch]) next += rules[ch];
                else next += ch;
            }
            current = next;
        }

        // Turtle state
        const stack = [];
        let turtle = {
            position: new THREE.Vector3(0, 0, 0),
            quaternion: new THREE.Quaternion()
        };

        let branchLength = 0.15 * globalSize;
        let currentRadius = BASE_RADIUS * thicknessFactor;

        const axisX = new THREE.Vector3(1, 0, 0);
        const axisY = new THREE.Vector3(0, 1, 0);
        const axisZ = new THREE.Vector3(0, 0, 1);
        const q = new THREE.Quaternion();

        const randomAngle = (base) => base + (Math.random() * 2 - 1) * variableAngle;

        const branchMatrices = [];
        const leafCandidates = [];
        const leafMatrices = [];

        // Interpret the string
        for (let i = 0; i < current.length; i++) {
            const ch = current[i];

            switch (ch) {
                case 'F': {
                    // collapse runs of F
                    let run = 1;
                    while (i + run < current.length && current[i + run] === 'F') run++;

                    const startPos = turtle.position.clone();
                    const forward = new THREE.Vector3(0, 1, 0)
                        .applyQuaternion(turtle.quaternion)
                        .multiplyScalar(branchLength * run);
                    turtle.position.add(forward);

                    // prune leaf candidates that are at startPos
                    const EPS = 1e-4;
                    for (let k = leafCandidates.length - 1; k >= 0; k--) {
                        if (leafCandidates[k].position.distanceTo(startPos) <= EPS) {
                            leafCandidates.splice(k, 1);
                        }
                    }

                    const segLen = branchLength * run;
                    if (segLen >= MIN_BRANCH_LENGTH) {
                        const m = new THREE.Matrix4();
                        const orientation = new THREE.Quaternion().setFromUnitVectors(axisY, forward.clone().normalize());
                        const radius = currentRadius;
                        const scale = new THREE.Vector3(radius, segLen, radius);
                        m.compose(startPos, orientation, scale);
                        branchMatrices.push(m);
                    }

                    i += run - 1;
                    break;
                }

                case 'X': {
                    // treat as potential leaf/tip
                    // leafCandidates.push({
                    //     position: turtle.position.clone(),
                    //     quaternion: turtle.quaternion.clone()
                    // });
                    break;
                }

                case '+':
                    turtle.quaternion.multiply(q.setFromAxisAngle(axisZ, randomAngle(baseAngle)));
                    break;
                case '-':
                    turtle.quaternion.multiply(q.setFromAxisAngle(axisZ, -randomAngle(baseAngle)));
                    break;
                case '&':
                    turtle.quaternion.multiply(q.setFromAxisAngle(axisX, randomAngle(baseAngle)));
                    break;
                case '^':
                    turtle.quaternion.multiply(q.setFromAxisAngle(axisX, -randomAngle(baseAngle)));
                    break;
                case '[':
                    stack.push({
                        position: turtle.position.clone(),
                        quaternion: turtle.quaternion.clone(),
                        length: branchLength,
                        radius: currentRadius
                    });
                    branchLength *= lengthFactor;
                    currentRadius *= lengthFactor;
                    break;
                case ']': {
                    const state = stack.pop();
                    if (!state) break;
                    const EPS = 1e-5;
                    const samePos = state.position.distanceTo(turtle.position) <= EPS;
                    const quatDot = Math.abs(state.quaternion.dot(turtle.quaternion));
                    const sameQuat = quatDot >= 1 - 1e-6;
                    if (!samePos || !sameQuat) {
                        turtle.position = state.position;
                        turtle.quaternion = state.quaternion;
                    }
                    branchLength = state.length;
                    if (state.radius !== undefined) currentRadius = state.radius;
                    break;
                }
                default:
                    break;
            }
        }

        // Convert leaves
        for (const c of leafCandidates) {
            const lm = new THREE.Matrix4();
            lm.compose(c.position, c.quaternion, new THREE.Vector3(1, 1, 1).multiplyScalar(globalSize * 0.25));
            leafMatrices.push(lm);
        }

        // Build Group with instanced meshes
        const g = new THREE.Group();

        // Branch instanced mesh
        // create a branch cylinder with reduced tessellation for performance
        // (lower radial/height segments reduces index/triangle count)
        const branchGeo = new THREE.CylinderGeometry(0.02, 0.02, 1, 8, 6);
        branchGeo.translate(0, 0.5, 0);
        // Adjust cap vertex normals so displacement pushes caps outward radially,
        // but blend with the original up-normal to avoid removing caps visually.
        try {
            branchGeo.computeVertexNormals();
            const posAttr = branchGeo.getAttribute('position');
            const normAttr = branchGeo.getAttribute('normal');
            if (posAttr && normAttr) {
                const p = posAttr.array;
                const n = normAttr.array;
                const cnt = posAttr.count;
                for (let i = 0; i < cnt; i++) {
                    const ix = i * 3;
                    const y = p[ix + 1];
                    // after translate, caps are near y==0 (bottom) or y==1 (top)
                    if (y <= 0.001 || y >= 0.999) {
                        // original normal
                        const oy = n[ix + 1];
                        // radial direction from center
                        let rx = p[ix + 0];
                        let rz = p[ix + 2];
                        const rlen = Math.hypot(rx, rz);
                        if (rlen > 1e-6) { rx /= rlen; rz /= rlen; } else { rx = 0; rz = 0; }
                        // blend factor: stronger radial at rim, weaker at cap center
                        const rimFactor = Math.min(1.0, Math.max(0.0, rlen / 0.06));
                        const blend = 0.5 * rimFactor; // 0..0.5
                        // blended normal = normalize( (1-blend)*up + blend*radial )
                        const upX = 0, upY = oy >= 0 ? 1 : -1, upZ = 0;
                        let bx = (1 - blend) * upX + blend * rx;
                        let by = (1 - blend) * upY + blend * 0;
                        let bz = (1 - blend) * upZ + blend * rz;
                        const blen = Math.hypot(bx, by, bz) || 1.0;
                        bx /= blen; by /= blen; bz /= blen;
                        n[ix + 0] = bx; n[ix + 1] = by; n[ix + 2] = bz;
                    }
                }
                normAttr.needsUpdate = true;
            }
        } catch (e) {}
        // Initialize shared material if needed
        if (!MyCoral._sharedBranchMat) {
            MyCoral._sharedBranchMat = new THREE.MeshStandardMaterial({
                color: 0xffffff, // White to allow vertex colors to tint
                metalness: 0.1,
                roughness: 0.8,
                side: THREE.DoubleSide,
                vertexColors: true
            });
        }

        const branchMat = MyCoral._sharedBranchMat;

        // if a texture was provided via options, use it as map / bump / displacement
        // Note: This assumes all corals use the SAME texture. If they differ, we can't share the material easily.
        if (this.userData && this.userData.texture) {
            try {
                if (branchMat.map !== this.userData.texture) {
                    branchMat.map = this.userData.texture;
                    branchMat.bumpMap = this.userData.texture;
                    branchMat.displacementMap = this.userData.texture;
                    branchMat.displacementScale = 0.04;
                    branchMat.bumpScale = 0.02;
                    branchMat.needsUpdate = true;
                }
            } catch (e) {}
        }

        // Add vertex colors to geometry
        const colorObj = new THREE.Color(hexColor);
        const count = branchGeo.attributes.position.count;
        const colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            colors[i * 3] = colorObj.r;
            colors[i * 3 + 1] = colorObj.g;
            colors[i * 3 + 2] = colorObj.b;
        }
        branchGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        const branchInst = new THREE.InstancedMesh(branchGeo, branchMat, Math.max(1, branchMatrices.length));
        branchInst.name = 'branches';
        for (let i = 0; i < branchMatrices.length; i++) {
            branchInst.setMatrixAt(i, branchMatrices[i]);
        }
        branchInst.instanceMatrix.needsUpdate = true;
        g.add(branchInst);

        // If this coral was flagged to use a Perlin-noise shader, replace branch material
        if (this.userData && this.userData.noise) {
            try {
                const shaderUniforms = {
                    uTime: { value: 0.0 },
                    uColor: { value: new THREE.Color(hexColor) },
                    uMap: { value: this.userData.texture || null }
                };
                const noiseVert = `
                    varying vec2 vUv;
                    void main() {
                        vUv = uv;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    }
                `;
                const noiseFrag = `
                    varying vec2 vUv;
                    uniform float uTime;
                    uniform vec3 uColor;
                    uniform sampler2D uMap;
                    // Simple 2D noise (hash) - not full Perlin but good for subtle variation
                    float hash(vec2 p) { p = vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3))); return -1.0 + 2.0 * fract(sin(p.x+p.y) * 43758.5453123); }
                    float noise(vec2 p) {
                        vec2 i = floor(p);
                        vec2 f = fract(p);
                        float a = hash(i + vec2(0.0,0.0));
                        float b = hash(i + vec2(1.0,0.0));
                        float c = hash(i + vec2(0.0,1.0));
                        float d = hash(i + vec2(1.0,1.0));
                        vec2 u = f*f*(3.0-2.0*f);
                        return mix(a, b, u.x) + (c - a)*u.y*(1.0 - u.x) + (d - b)*u.x*u.y;
                    }
                    void main() {
                        vec2 uv = vUv * 3.0;
                        float n = noise(uv + uTime * 0.1);
                        vec3 base = uColor;
                        vec4 tex = texture2D(uMap, vUv);
                        vec3 col = mix(base, tex.rgb, 0.6) + n * 0.08;
                        gl_FragColor = vec4(col, 1.0);
                    }
                `;
                const shaderMat = new THREE.ShaderMaterial({
                    uniforms: shaderUniforms,
                    vertexShader: noiseVert,
                    fragmentShader: noiseFrag
                });
                branchInst.material = shaderMat;
            } catch (e) {}
        }

        // Leaves instanced mesh (if any)
        if (leafMatrices.length > 0) {
            const leafGeo = new THREE.IcosahedronGeometry(0.2 * globalSize, 0);
                const leafMat = new THREE.MeshStandardMaterial({
                    color: hexColor,
                    metalness: 0,
                    roughness: 0.8
                });
                if (this.userData && this.userData.texture) {
                    try { leafMat.map = this.userData.texture; leafMat.needsUpdate = true; } catch (e) {}
                }
            const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, leafMatrices.length);
            leafInst.name = 'leaves';
            for (let i = 0; i < leafMatrices.length; i++) {
                leafInst.setMatrixAt(i, leafMatrices[i]);
            }
            leafInst.instanceMatrix.needsUpdate = true;
            g.add(leafInst);
        }

        // final adjustments to match previous placement expectations
        // scale down slightly so multiple corals look good on the plane (your MyContents also used 0.2-1 sizes)
        g.scale.setScalar(0.4 * globalSize);
        // lower so anchored to plane roughly the same as before
        g.position.y = 0;

        return g;
    }

    buildCylinderMesh(globalSize, hexColor) {
        // Create a simple cylinder to represent distant coral
        const group = new THREE.Group();
        
        const height = 0.6 * globalSize;
        const radius = 0.1 * globalSize;
        
        // reduced tessellation cylinder for distant LOD to lower triangle count
        const cylinderGeo = new THREE.CylinderGeometry(radius, radius * 0.8, height, 8, 6);
        cylinderGeo.translate(0, height / 2, 0); // Position base at origin
        // Adjust cap normals for cylinder LOD so displacement affects rims correctly
        try {
            cylinderGeo.computeVertexNormals();
            const posAttrC = cylinderGeo.getAttribute('position');
            const normAttrC = cylinderGeo.getAttribute('normal');
            if (posAttrC && normAttrC) {
                const p = posAttrC.array;
                const n = normAttrC.array;
                const cnt = posAttrC.count;
                for (let i = 0; i < cnt; i++) {
                    const ix = i * 3;
                    const y = p[ix + 1];
                    // cylinder translated so base at y==0 and top at y==height
                    if (y <= 0.001 || y >= (height - 0.001)) {
                        let nx = p[ix + 0];
                        let nz = p[ix + 2];
                        const len = Math.hypot(nx, nz);
                        if (len > 1e-6) {
                            nx /= len; nz /= len;
                        } else { nx = 0; nz = 0; }
                        n[ix + 0] = nx; n[ix + 1] = 0; n[ix + 2] = nz;
                    }
                }
                normAttrC.needsUpdate = true;
            }
        } catch (e) {}
        
        // Initialize shared material if needed
        if (!MyCoral._sharedCylinderMat) {
            MyCoral._sharedCylinderMat = new THREE.MeshStandardMaterial({
                color: 0xffffff,
                metalness: 0.1,
                roughness: 0.8,
                side: THREE.DoubleSide,
                vertexColors: true
            });
        }
        
        const cylinderMat = MyCoral._sharedCylinderMat;

        if (this.userData && this.userData.texture) {
            try {
                if (cylinderMat.map !== this.userData.texture) {
                    cylinderMat.map = this.userData.texture;
                    cylinderMat.displacementMap = this.userData.texture;
                    cylinderMat.displacementScale = 0.06;
                    cylinderMat.needsUpdate = true;
                }
            } catch (e) {}
        }

        // Add vertex colors
        const colorObj = new THREE.Color(hexColor);
        const count = cylinderGeo.attributes.position.count;
        const colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            colors[i * 3] = colorObj.r;
            colors[i * 3 + 1] = colorObj.g;
            colors[i * 3 + 2] = colorObj.b;
        }
        cylinderGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        
        const cylinderMesh = new THREE.Mesh(cylinderGeo, cylinderMat);
        group.add(cylinderMesh);
        
        // Match the scaling applied to the full coral mesh
        group.scale.setScalar(0.4 * globalSize);
        group.position.y = 0;
        
        return group;
    }

    // Optional helpers (compatibility with your original API)
    getStatistics() {
        const branches = this.children.find(c => c.name === 'branches');
        const leaves = this.children.find(c => c.name === 'leaves');
        let s = '';
        if (branches) s += `Branches: ${branches.count ?? 0}\n`;
        if (leaves) s += `Leaves: ${leaves.count ?? 0}\n`;
        return s;
    }

    applyShading(style) {
        const wire = style === 'wireframe';
        this.traverse(obj => {
            if (obj.isMesh && obj.material && 'wireframe' in obj.material) {
                obj.material.wireframe = wire;
            }
        });
    }

    editCoral(angle, axis = new THREE.Vector3(0, 0, 1)) {
        if (typeof angle !== 'number') return;

        // Ensure coral pivots around its base: this group's origin should be at base.       
        // // Set local rotation (overwrites per-frame lever angle).
        // Use axis-aligned rotation mapped to Euler if axis is canonical Z (common case).
        const ax = axis.clone().normalize();
        // For common case (Z axis), set rotation.z directly for simplicity & performance
        if (ax.x === 0 && ax.y === 0 && Math.abs(ax.z - 1) < 1e-6) {
            this.rotation.z = angle;
        } else {
            // generic axis: build quaternion and apply to group
            const q = new THREE.Quaternion().setFromAxisAngle(ax, angle);
            this.quaternion.copy(q);
        }
    }

    dispose() {
        this.traverse(obj => {
            if (obj.geometry) obj.geometry.dispose();
            if (obj.material) {
                if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
                else obj.material.dispose();
            }
        });
    }

    update(delta) {
        if (!this.app || !this.app.timePaused) {
            this._age += delta;

            const baseX = this.position.x;
            const baseZ = this.position.z;

            //this.position.x = baseX + Math.sin(this._age) * 0.001;
            //this.position.z = baseZ + Math.cos(this._age) * 0.001;
            const swayAngle = Math.sin(this._age * 0.5) * 0.05; // radians
            this.editCoral(swayAngle); // slow rotation

            if (this.app && this.app.camera && this.lod) {
                this.lod.update(this.app.camera);
                const visible = this.lod.children.find(c => c.visible);
                if (visible) {
                    this.mesh = visible;
                    this.lod.children.forEach(c => c.userData._active = (c === visible));
                }
            }
        }
        // update shader time uniform if present
        if (this._coralShaderUniforms && this._coralShaderUniforms.uTime) {
            this._coralShaderUniforms.uTime.value += delta || 0.016;
        }
    }

    // Apply a simple Perlin-like noise shader to branch geometry for subtle natural variation
    applyNoiseShader() {
        try {
            // find instanced mesh for branches
            let branchInst = null;
            this.traverse(obj => { if (obj && obj.isInstancedMesh && obj.name === 'branches') branchInst = obj; });
            if (!branchInst) return;
            const hexColor = this.userData.color || 0xff8866;
            const shaderUniforms = {
                uTime: { value: 0.0 },
                uColor: { value: new THREE.Color(hexColor) },
                uMap: { value: this.userData.texture || null }
            };
            const noiseVert = `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `;
            const noiseFrag = `
                varying vec2 vUv;
                uniform float uTime;
                uniform vec3 uColor;
                uniform sampler2D uMap;
                float hash(vec2 p) { p = vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3))); return -1.0 + 2.0 * fract(sin(p.x+p.y) * 43758.5453123); }
                float noise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    float a = hash(i + vec2(0.0,0.0));
                    float b = hash(i + vec2(1.0,0.0));
                    float c = hash(i + vec2(0.0,1.0));
                    float d = hash(i + vec2(1.0,1.0));
                    vec2 u = f*f*(3.0-2.0*f);
                    return mix(a, b, u.x) + (c - a)*u.y*(1.0 - u.x) + (d - b)*u.x*u.y;
                }
                void main() {
                    vec2 uv = vUv * 3.0;
                    float n = noise(uv + uTime * 0.1);
                    vec3 base = uColor;
                    vec4 tex = texture2D(uMap, vUv);
                    vec3 col = mix(base, tex.rgb, 0.6) + n * 0.08;
                    gl_FragColor = vec4(col, 1.0);
                }
            `;
            const shaderMat = new THREE.ShaderMaterial({ uniforms: shaderUniforms, vertexShader: noiseVert, fragmentShader: noiseFrag });
            branchInst.material = shaderMat;
            this._coralShaderUniforms = shaderUniforms;
        } catch (e) {}
    }
}

export default MyCoral;
